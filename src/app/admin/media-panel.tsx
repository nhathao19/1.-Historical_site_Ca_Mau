import { useRef, useState, type FormEvent } from "react";
import { safeMedia } from "@/modules/learning/catalog";
import { Photo } from "@/modules/learning/photo";
import { demoKey, localBucket, localMode, localRoot } from "@/modules/media/delivery";
import { api, detail, media as siteMedia, Problem, problem, sites, type Detail, type Media } from "./client";

type Intent = { mediaId: string; method: string; uploadUrl: string; requiredHeaders: Record<string, string> };
const labels = {
  PENDING: "Chờ xác minh", READY: "Sẵn sàng", FAILED: "Xác minh thất bại", DELETING: "Đang chờ xóa",
};
const pending = "Đã ẩn tư liệu. Đang chờ xóa tệp. Thử lại sau ít nhất 6 phút kể từ lúc tạo tệp.";

export async function putFile(intent: Intent, file: File) {
  const prefix = localRoot + "/s3/" + localBucket + "/";
  const { uploadUrl, method, requiredHeaders } = intent;
  if (localMode() !== "local" || method !== "PUT" || !uploadUrl.startsWith(prefix) ||
      !demoKey(uploadUrl.slice(prefix.length).split("?")[0]) || !new URL(uploadUrl).searchParams.has("X-Amz-Signature") ||
      requiredHeaders["Content-Type"] !== file.type || requiredHeaders["If-None-Match"] !== "*" ||
      Object.keys(requiredHeaders).length !== 2) {
    throw new Problem("Địa chỉ hoặc thông tin tải tệp không hợp lệ. Đã dừng gửi tệp.");
  }
  // The browser computes the signed Content-Length from the raw File.
  const result = await fetch(uploadUrl, {
    method, body: file, headers: requiredHeaders, credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
  }).catch(() => { throw new Problem("Không kết nối được kho tệp cục bộ. Kiểm tra Wrangler rồi thử xác minh."); });
  if (!result.ok) {
    if (result.status === 412) throw new Problem("Tệp đã tồn tại. Hãy xác minh lại, không tải đè.");
    if (result.status === 403) throw new Problem("Liên kết đã hết hạn hoặc tệp không khớp. Hãy chọn lại tệp.");
    throw new Problem("Không thể tải tệp lên. Kiểm tra kho tệp và thử lại.");
  }
}

export function MediaPanel({ site, tradition = false, busy, lock, onDraft, onRefresh }: {
  onRefresh: (items: Media[]) => void;
  site: Pick<Detail, "id" | "deletedAt" | "media">; tradition?: boolean; busy: boolean; lock: (value: boolean) => void; onDraft: (value: boolean) => void;
}) {
  const owner = (tradition ? "/api/admin/traditions" : sites) + "/" + site.id;
  const media = tradition ? owner + "/media" : siteMedia;
  const complete = (id: string) => api(media + "/" + id + "/complete", "POST");
  const latest = async () => tradition ? (await api<{ data: { media: Media[] } }>(owner)).body.data : detail(site.id);
  const drafts = useRef(new Set<string>());
  function draft(id: string, active: boolean) {
    if (active) drafts.current.add(id);
    else drafts.current.delete(id);
    onDraft(drafts.current.size > 0);
  }
  const [generation, setGeneration] = useState(0);
  const [items, setItems] = useState(site.media);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const visible = items.filter(item => !item.objectDeletedAt);

  async function run(action: () => Promise<string>) {
    if (busy) return;
    lock(true); setStatus("Đang xử lý tư liệu…"); setError("");
    try {
      const message = await action();
      setStatus(message);
    } catch (err) {
      const failure = problem(err);
      setStatus("");
      setError([failure.message, ...Object.values(failure.fields)].join(" "));
    } finally {
      try {
        const fresh = (await latest()).media;
        onRefresh(fresh);
        // A refresh for one file must not replace an unsaved draft on another.
        setItems(fresh.map(file => drafts.current.has(file.id) ? items.find(m => m.id === file.id) ?? file : file));
      }
      catch { setError(previous => previous + " Không thể cập nhật danh sách. Hãy tải lại tư liệu."); }
      lock(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get("file");
    if (!(file instanceof File) || !file.size) { setError("Hãy chọn tệp có nội dung."); return; }
    void run(async () => {
      if (localMode() !== "local") throw new Problem("Tải tệp chỉ khả dụng khi bật R2 cục bộ trong môi trường phát triển.");
      setStatus("Đang chuẩn bị tải tệp…");
      const { body } = await api<{ data: Intent }>(media + "/upload-intents", "POST", {
        ...(tradition ? {} : { siteId: site.id }), fileName: file.name, mimeType: file.type, sizeBytes: file.size,
        mediaType: file.type.startsWith("video/") ? "VIDEO" : "IMAGE",
        altText: String(values.get("altText")).trim() || null,
      });
      setStatus("Đang tải tệp lên…");
      await putFile(body.data, file);
      setStatus("Đang xác minh tệp…");
      await complete(body.data.mediaId);
      draft("upload", false);
      form.reset();
      return "Tệp đã được xác minh và hiển thị công khai.";
    });
  }

  function update(event: FormEvent<HTMLFormElement>, item: Media) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void run(async () => {
      const live = (await latest()).media.find(m => m.id === item.id);
      if (live?.updatedAt !== item.updatedAt) throw new Problem("Tư liệu đã thay đổi. Hãy sao chép nội dung cần giữ trước khi tải lại tư liệu.");
      await api(media + "/" + item.id, "PATCH", {
        altText: String(values.get("altText")).trim() || null, displayOrder: Number(values.get("displayOrder")),
      });
      draft(item.id, false);
      return "Đã cập nhật tư liệu.";
    });
  }

  function remove(item: Media) {
    const retry = item.status === "DELETING";
    if (!retry && !window.confirm("Xóa tệp này? Tệp sẽ bị ẩn ngay khỏi trang công khai.")) return;
    void run(async () => {
      const result = await api(media + "/" + item.id, "DELETE");
      draft(item.id, false);
      return result.status === 202 ? pending : "Đã xác nhận xóa tệp.";
    });
  }

  function refresh() {
    const changed = [...drafts.current].filter(id => id !== "upload");
    if (changed.length && !window.confirm("Bỏ thay đổi chưa lưu của tư liệu và tải lại?")) return;
    changed.forEach(id => draft(id, false));
    if (changed.length) setGeneration(n => n + 1);
    void run(async () => "Đã làm mới tư liệu.");
  }

  return <fieldset disabled={busy}>
    {site.deletedAt ? visible.length > 0 && <button onClick={() => run(async () => {
      const response = await api(owner, "DELETE");
      return response.status === 202 ? pending : "Đã xóa các tệp còn lại.";
    })}>Thử xóa lại các tệp</button> : <form onSubmit={upload} onChange={() => draft("upload", true)} className="upload">
      <p className="hint">JPEG, PNG, WebP hoặc video MP4, WebM. Tệp sẽ công khai khi xác minh thành công.</p>
      <label>Chọn tệp<input type="file" required name="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"/></label>
      <label>Mô tả tệp<input name="altText" maxLength={500}/></label>
      <button className="primary" type="submit">Tải tệp lên</button>
    </form>}
    <div role="status">{status}</div>
    {error && <p role="alert">{error}</p>}
    <div className="bar"><strong>{visible.length} tệp</strong>
      <button onClick={refresh}>Tải lại tư liệu</button>
    </div>
    {visible.map((item, index) => {
      const ready = !site.deletedAt && item.status === "READY";
      const url = ready && safeMedia(item.url);
      return <section className="fileRow" key={item.id + item.updatedAt + generation}>
        <div className="bar">
          <strong>{item.type === "IMAGE" ? "Ảnh" : "Video"} {index + 1}</strong>
          <span className={ready ? "badge" : "badge muted"}>{labels[item.status]}</span>
        </div>
        {url && (item.type === "IMAGE" ? <Photo url={url} alt={item.altText || "Ảnh tư liệu"}/> :
          <video controls playsInline preload="metadata" src={url} aria-label={item.altText || "Video tư liệu"}/>)}
        {ready && !url && <p>Chưa có đường dẫn xem trước.</p>}
        {ready && <form onChange={() => draft(item.id, true)} onSubmit={event => update(event, item)}>
          <label>Mô tả thay thế<input name="altText" defaultValue={item.altText ?? ""} maxLength={500}/></label>
          <label>Thứ tự hiển thị<input type="number" name="displayOrder" required min={0} max={2147483647}
            defaultValue={item.displayOrder}/></label>
          <button>Lưu tư liệu</button>
        </form>}
        {item.status === "PENDING" && <button onClick={() => run(async () => {
          await complete(item.id);
          return "Đã xác minh tệp.";
        })}>Xác minh lại</button>}
        {item.status === "FAILED" && <p>Hãy xóa tệp lỗi và tải lại từ đầu.</p>}
        <button className="danger" onClick={() => remove(item)}>
          {item.status === "DELETING" ? "Thử xóa lại" : "Xóa tệp"}
        </button>
      </section>;
    })}
  </fieldset>;
}
