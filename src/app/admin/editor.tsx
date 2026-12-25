import { arrange, type Article } from "@/modules/sites/article";
import { ArticleEditor } from "./article-editor";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { api, checkVersion, detail, pointsPayload, problem, sessionEnded, sites, type Area, type Detail,
  type DraftPoint, type Problem } from "./client";
import {
  clearEditorLogoutGuard,
  isLogoutNavigationAllowed,
  isLogoutPending,
  setEditorLogoutGuard,
  subscribeLogoutPending,
} from "./logout-guard";
import { MediaPanel } from "./media-panel";

type Props = {
  areas: Area[]; site: Detail | null;
  onDirty: () => void;
  change: (site?: Detail | null, message?: string) => void;
};

export function Editor({ areas, site, change, onDirty }: Props) {
  const [points, setPoints] = useState<DraftPoint[]>(() => site?.milestones.map(m => ({
    id: m.id, key: m.id, title: m.title, description: m.description ?? "", dateLabel: m.dateLabel ?? "", sortOrder: String(m.sortOrder),
  })) ?? []);
  const [layout, setLayout] = useState<Article | undefined>();
  const [media, setMedia] = useState(site?.media ?? []);
  const ready = media.filter(m => m.status === "READY" && !m.objectDeletedAt);
  const article = arrange(layout ?? site?.article ?? { sections: [], placements: [] }, ready, points);
  const [changedPoints, setChangedPoints] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [mediaDirty, setMediaDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const logoutPending = useSyncExternalStore(subscribeLogoutPending, isLogoutPending, () => false);
  const locked = busy || logoutPending;
  const [error, setError] = useState<Problem>();
  const banner = useRef<HTMLDivElement>(null);
  const guardOwner = useRef<object>({});
  const stale = !!site && error?.status === 409;
  useEffect(() => {
    const owner = guardOwner.current;
    setEditorLogoutGuard(owner, { dirty, mediaDirty, busy });
  }, [dirty, mediaDirty, busy]);
  useEffect(() => {
    const owner = guardOwner.current;
    return () => clearEditorLogoutGuard(owner);
  }, []);
  useEffect(() => {
    if (!dirty && !mediaDirty && !busy) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!sessionEnded && !isLogoutNavigationAllowed()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, mediaDirty, busy]);

  function discard() {
    return (!dirty && !mediaDirty) || window.confirm("Bỏ các thay đổi chưa lưu của di tích và tư liệu?");
  }
  function fail(err: unknown) {
    setError(problem(err));
    requestAnimationFrame(() => banner.current?.focus());
  }
  function revise(next: DraftPoint[]) {
    if (isLogoutPending()) return;
    onDirty(); setDirty(true); setChangedPoints(true); setPoints(next);
  }
  function add() {
    const used = new Set(points.map(p => Number(p.sortOrder)));
    let order = Math.max(-1, ...used) + 1;
    if (order > 2147483647 || !Number.isFinite(order)) {
      order = 0;
      while (used.has(order)) order++;
    }
    revise([...points, { key: crypto.randomUUID(), title: "", dateLabel: "", description: "", sortOrder: String(order) }]);
    requestAnimationFrame(() => document.getElementById("point-" + points.length)?.focus());
  }
  const field = (name: string) => error?.fields[name] && <small className="invalid">{error.fields[name]}</small>;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (locked || isLogoutPending() || stale || site?.deletedAt) return;
    if (mediaDirty && !window.confirm("Lưu di tích sẽ bỏ các chỉnh sửa tư liệu chưa lưu và tệp chưa tải lên. Tiếp tục?")) return;
    const values = new FormData(e.currentTarget);
    const text = (key: string) => String(values.get(key) ?? "").trim();
    setBusy(true); setError(undefined);
    try {
      const payload = {
        ...(layout ? { article } : {}),
        name: text("name"), communeId: text("communeId"),
        ...(!site && text("slug") ? { slug: text("slug") } : {}),
        address: text("address") || null, introduction: text("introduction") || null,
        educationalValue: text("educationalValue") || null,
        ...(changedPoints ? { milestones: pointsPayload(points) } : {}),
      };
      if (site) await checkVersion(site);
      const result = await api<{ data: Detail }>(site ? sites + "/" + site.id : sites, site ? "PATCH" : "POST", payload);
      change(result.body.data, site ? "Đã lưu thay đổi." : "Đã tạo di tích. Bạn có thể tải ảnh và video lên.");
    } catch (err) { fail(err); }
    finally { setBusy(false); }
  }

  async function reload() {
    if (locked || isLogoutPending() || !site || !discard()) return;
    setBusy(true);
    try { change(await detail(site.id)); }
    catch (err) { fail(err); }
    finally { setBusy(false); }
  }

  return <>
    <div className="bar editorLinks">
      <button disabled={locked} onClick={() => { if (!isLogoutPending() && discard()) change(); }}>← Danh sách di tích</button>
      {site && !site.deletedAt && <a href={"/di-tich/" + encodeURIComponent(site.slug)}
        target="_blank" rel="noopener noreferrer">Xem trang di tích ↗</a>}
    </div>
    <div className="editorGrid">
      <form className="sheet editForm" onSubmit={submit} onChange={() => { if (isLogoutPending()) return; onDirty(); setDirty(true); }}>
        <header className="formHeading">
          <h2>{site?.deletedAt ? "Hồ sơ di tích" : "Biên tập hồ sơ di tích"}</h2>
          <p>Văn bản, tư liệu kèm chú thích và các mốc lịch sử.</p>
        </header>
        {error && <div tabIndex={-1} role="alert" ref={banner}>
          {error.message}{field("article")}{field("milestones")}
          {stale && <p>Bản nháp vẫn còn. Hãy sao chép nội dung cần giữ trước khi tải lại.</p>}
          {site && <button type="button" disabled={locked} onClick={reload}>Tải lại di tích</button>}
        </div>}
        <fieldset disabled={locked || !!site?.deletedAt}>
          <legend>1. Thông tin di tích</legend>
          <div className="pair">
            <label>Tên di tích *<input name="name" required maxLength={240} defaultValue={site?.name}
            placeholder="Nhập tên di tích"/>{field("name")}</label>
            <label>Xã, phường *<select name="communeId" required defaultValue={site?.communeId ?? ""}>
              <option value="">Chọn xã, phường</option>
              {areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}
            </select>{field("communeId")}</label>
          </div>
          <div className="pair">
            <label>Đường dẫn (slug)<input name="slug" readOnly={!!site} defaultValue={site?.slug}
              maxLength={240} placeholder="Để trống để tự tạo"/>{field("slug")}</label>
            <label>Địa chỉ<input name="address" defaultValue={site?.address ?? ""}/>{field("address")}</label>
          </div>
          <label>Giới thiệu (đoạn dẫn)<textarea rows={4} name="introduction" defaultValue={site?.introduction ?? ""}/>{field("introduction")}</label>
          <label>Giá trị giáo dục<textarea rows={4} name="educationalValue" defaultValue={site?.educationalValue ?? ""}/>
            {field("educationalValue")}</label>
        </fieldset>
        <fieldset disabled={locked || !!site?.deletedAt}>
          <ArticleEditor article={article} points={points} media={ready} update={next => {
            if (isLogoutPending()) return;
            onDirty(); setDirty(true); setLayout(next);
          }}/>
        </fieldset>
        <fieldset disabled={locked || !!site?.deletedAt}>
          <legend className="timelineTitle">3. Mốc lịch sử</legend>
          <p className="hint">Xóa mốc sẽ chuyển tư liệu của mốc về cuối bài.</p>
          <p className="hint">Mốc có số thứ tự nhỏ hơn sẽ hiện trước. Mỗi mốc cần một số riêng.</p>
          {points.map((point, i) => {
            const edit = (patch: Partial<DraftPoint>) => revise(points.map((item, index) => index === i ? { ...item, ...patch } : item));
            const path = "milestones." + i + ".";
            return <div className="point" key={point.key}>
              <div className="bar"><strong>Mốc {i + 1}</strong>
                {!site?.deletedAt && <button type="button" className="danger" onClick={() => {
                  if ((!point.title && !point.description && !point.dateLabel) || window.confirm("Bỏ mốc này khi lưu di tích?")) {
                    revise(points.filter(p => p.key !== point.key));
                  }
                }}>Xóa mốc</button>}</div>
              <label>Tiêu đề mốc *<input required id={"point-" + i} maxLength={240} value={point.title}
                onChange={e => edit({ title: e.target.value })}/>{field(path + "title")}</label>
              <div className="pair">
                <label>Thời gian<input maxLength={80} value={point.dateLabel} onChange={e => edit({ dateLabel: e.target.value })}/>
                  {field(path + "dateLabel")}</label>
                <label>Thứ tự *<input type="number" min="0" max="2147483647" required value={point.sortOrder}
                  onChange={e => edit({ sortOrder: e.target.value })}/>{field(path + "sortOrder")}</label>
              </div>
              <label>Mô tả<textarea rows={2} value={point.description} onChange={e => edit({ description: e.target.value })}/>
                {field(path + "description")}</label>
            </div>;
          })}
          {changedPoints && !points.length && !!site?.milestones.length && <p className="invalid">Lưu sẽ xóa tất cả mốc lịch sử.</p>}
          {!site?.deletedAt && <button type="button" onClick={add}>＋ Thêm mốc</button>}
        </fieldset>
        {!site?.deletedAt && <div className="saveRow">
          <span className="hint">{dirty ? "Có thay đổi chưa lưu" : "* Thông tin bắt buộc"}</span>
          <button className="primary" type="submit" disabled={locked || stale || (!!site && !dirty)}>
            {busy ? "Đang xử lý…" : logoutPending ? "Đang đăng xuất…" : site ? "Lưu thay đổi" : "Tạo di tích"}
          </button>
        </div>}
      </form>
      <aside id="media" className="sheet mediaPanel" tabIndex={-1}>
        <h2>Ảnh và video</h2>
        {site ? <MediaPanel onRefresh={setMedia} site={site} busy={locked} lock={setBusy} onDraft={value => { setMediaDirty(value); onDirty(); }}/> : <p className="hint">Lưu di tích trước để tải tư liệu lên.</p>}
      </aside>
    </div>
  </>;
}
