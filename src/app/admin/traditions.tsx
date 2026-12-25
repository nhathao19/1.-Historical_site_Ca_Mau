"use client";

import { useEffect, useState, type FormEvent } from "react";
import { arrange } from "@/modules/sites/article";
import { originals, type Edition } from "@/modules/traditions/content";
import { api, problem, type Media } from "./client";
import { ArticleEditor } from "./article-editor";
import { HistoricalProfilesEditor } from "./historical-profiles-editor";
import { MediaPanel } from "./media-panel";

const endpoint = "/api/admin/traditions";
type Row = { id: string; title: string; slug: string; updatedAt: string; deletedAt: string | null };
type Entry = Omit<Edition, "historicalProfiles"> & Row & { media: Media[]; historicalProfiles?: Edition["historicalProfiles"] | null };
type Draft = Edition & Partial<Row> & { media: Media[] };

function layout(draft: Pick<Edition, "article" | "milestones"> & { media: Media[] }, media = draft.media) {
  return arrange(draft.article, media.filter(m => m.status === "READY"), draft.milestones);
}

function message(error: unknown) {
  const p = problem(error);
  return [p.message, ...Object.values(p.fields)].join(" ");
}

export function Traditions() {
  const [rows, setRows] = useState<Row[]>();
  const [draft, setDraft] = useState<Draft>();
  const [revision, refresh] = useState(0);
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const [dirty, mark] = useState(false);
  const [fileDirty, markFile] = useState(false);

  useEffect(() => {
    const job = new AbortController();
    api<{ data: Row[] }>(endpoint, "GET", undefined, job.signal).then(r => {
      if (!job.signal.aborted) setRows(r.body.data);
    }).catch(e => { if (!job.signal.aborted) fail(message(e)); });
    return () => job.abort();
  }, [revision]);

  useEffect(() => {
    if (!dirty && !fileDirty && !busy) return;
    const block = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", block);
    return () => window.removeEventListener("beforeunload", block);
  }, [dirty, fileDirty, busy]);

  function reset() { fail(""); notify(""); mark(false); markFile(false); }
  function start(edition?: Edition) {
    reset();
    setDraft({ ...(edition ?? { title: "", slug: "", lead: "", sources: [], milestones: [],
      article: { sections: [{ id: crypto.randomUUID(), heading: "Giới thiệu", body: "" }], placements: [] } }), media: [] });
  }
  async function open(row: Row) {
    reset(); lock(true);
    try {
      const { body: { data } } = await api<{ data: Entry }>(endpoint + "/" + row.id);
      setDraft({ ...data, historicalProfiles: Array.isArray(data.historicalProfiles) ? data.historicalProfiles : undefined,
        article: layout(data) });
    } catch (e) { fail(message(e)); }
    finally { lock(false); }
  }
  function back() {
    if ((dirty || fileDirty) && !window.confirm("Bỏ thay đổi chưa lưu và trở lại danh sách?")) return;
    reset(); setDraft(undefined); refresh(n => n + 1);
  }
  async function remove(row: Row) {
    if (!row.deletedAt && !window.confirm("Ngừng đăng “" + row.title + "” và yêu cầu xóa toàn bộ tư liệu của bài?")) return;
    reset(); lock(true);
    try {
      const response = await api(endpoint + "/" + row.id, "DELETE");
      notify(response.status === 202 ? "Đã ẩn bài. Chờ xóa tư liệu, thử lại sau ít nhất 6 phút từ khi tạo tệp." : "Đã ẩn bài và xác nhận không còn tệp.");
      refresh(n => n + 1);
    } catch (e) { fail(message(e)); }
    finally { lock(false); }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || busy || fileDirty) return;
    const { slug, title, lead, sources, milestones, historicalProfiles, id, updatedAt } = draft;
    const edition: Edition = {
      slug,
      title,
      lead,
      sources: sources.map(s => s.trim()).filter(Boolean),
      milestones,
      article: layout(draft),
      ...(Array.isArray(historicalProfiles) ? { historicalProfiles } : {}),
    };
    lock(true); fail(""); notify("");
    try {
      const { body: { data } } = await api<{ data: Entry }>(endpoint + (id ? "/" + id : ""),
        id ? "PATCH" : "POST", { edition, version: updatedAt });
      setDraft({ ...data, historicalProfiles: Array.isArray(data.historicalProfiles) ? data.historicalProfiles : undefined,
        article: layout(data) }); mark(false); notify("Đã lưu chuyên đề.");
    } catch (e) { fail(message(e)); }
    finally { lock(false); }
  }
  function change(fields: Partial<Edition>) {
    mark(true); notify("");
    setDraft(old => old && { ...old, ...fields });
  }
  const status = <>{error && <p role="alert">{error}</p>}{notice && <p role="status" className="success">{notice}</p>}</>;
  if (!draft) return <>
    <div className="titleRow"><div><h2>Chuyên đề truyền thống</h2><p>Bài đọc độc lập · Công khai ngay khi lưu</p></div>
      <button disabled={busy || !rows} className="primary" onClick={() => start()}>＋ Tạo chuyên đề</button>
    </div>
    {status}
    {error && <button onClick={() => { reset(); refresh(n => n + 1); }}>Tải lại</button>}
    {!rows && !error && <p>Đang tải chuyên đề…</p>}
    {rows && <div className="sheet editForm">
      {rows.length === 0 && <p>Chưa có bài trong cơ sở dữ liệu. Trang công khai đang dùng hai bản đọc gốc.</p>}
      {originals.filter(o => !rows.some(r => r.slug === o.slug)).map(o =>
        <div className="bar" key={o.slug}><strong>{o.title}</strong>
          <button disabled={busy} onClick={() => start(o)}>Biên tập bản gốc</button></div>)}
      {rows.map(row => <div className="bar" key={row.id}>
        <div><h3>{row.title}</h3>{row.deletedAt ? <span className="badge muted">Đã ẩn</span> :
          <a target="_blank" rel="noopener" href={"/truyen-thong#" + row.slug}>Xem bài ↗</a>}</div>
        <div className="buttons">
          {!row.deletedAt && <button disabled={busy} onClick={() => open(row)}>Biên tập</button>}
          <button className="danger" disabled={busy} onClick={() => remove(row)}>{row.deletedAt ? "Kiểm tra xóa tệp" : "Xóa chuyên đề"}</button>
        </div>
      </div>)}
    </div>}
  </>;

  const { title, slug, lead, sources, milestones, media, id } = draft;
  function reorder(points: Edition["milestones"]) {
    change({ milestones: points.map((p, sortOrder) => ({ ...p, sortOrder })) });
  }
  return <>
    <div className="titleRow">
      <button disabled={busy} onClick={back}>← Danh sách chuyên đề</button>
      {id && <a href={"/truyen-thong#" + slug} target="_blank" rel="noopener">Xem bài công khai ↗</a>}
    </div>
    <div className="editorGrid traditionDesk">
      <form className="sheet editForm" onSubmit={save}>
        <fieldset disabled={busy}>
          <legend>{id ? "Biên tập chuyên đề" : "Chuyên đề mới"}</legend>
          <label>Tiêu đề *<input required value={title} maxLength={240} onChange={e => change({ title: e.target.value })}/></label>
          <label>Đường dẫn *<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={240} disabled={!!id}
            placeholder="ten-chuyen-de" value={slug} onChange={e => change({ slug: e.target.value })}/></label>
          <label>Đoạn dẫn *<textarea required rows={4} value={lead} onChange={e => change({ lead: e.target.value })}/></label>
          <label>Nguồn HTTPS * · mỗi dòng một liên kết<textarea rows={4} required value={sources.join("\n")}
            onChange={e => change({ sources: e.target.value.split("\n") })}/></label>
        </fieldset>
        <fieldset disabled={busy}>
          <ArticleEditor tradition article={layout(draft)} update={article => change({ article })} media={media}
            points={milestones.map(p => ({ ...p, key: p.id, sortOrder: String(p.sortOrder),
              dateLabel: p.dateLabel ?? "", description: p.description ?? "" }))}/>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Dấu mốc lịch sử</legend>
          {milestones.map((point, i) => {
            function edit(fields: Partial<typeof point>) {
              change({ milestones: milestones.map(p => p.id === point.id ? { ...p, ...fields } : p) });
            }
            function move(delta: number) {
              const next = [...milestones];
              next.splice(i, 1); next.splice(i + delta, 0, point); reorder(next);
            }
            return <div className="point" key={point.id}>
              <div className="bar"><strong>Mốc {i+1}</strong><div className="buttons">
                <button type="button" disabled={!i} onClick={() => move(-1)}>↑ Lên</button>
                <button type="button" disabled={i === milestones.length-1} onClick={() => move(1)}>↓ Xuống</button>
              </div></div>
              <label>Thời gian<input maxLength={80} value={point.dateLabel ?? ""} onChange={e => edit({ dateLabel: e.target.value })}/></label>
              <label>Tên mốc *<input required maxLength={240} value={point.title} onChange={e => edit({ title: e.target.value })}/></label>
              <label>Diễn giải<textarea value={point.description ?? ""} onChange={e => edit({ description: e.target.value })}/></label>
              <button type="button" className="danger" onClick={() => {
                if (window.confirm("Xóa mốc và chuyển tư liệu về cuối bài?")) reorder(milestones.filter(m => m !== point));
              }}>Xóa mốc</button>
            </div>;
          })}
          <button type="button" onClick={() => reorder([...milestones, {
            id: crypto.randomUUID(), title: "", description: null, dateLabel: null, sortOrder: milestones.length,
          }])}>＋ Thêm mốc</button>
        </fieldset>
        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          <HistoricalProfilesEditor
            profiles={draft.historicalProfiles ?? []}
            media={media}
            update={next => change({ historicalProfiles: next })}
          />
        </fieldset>
        {status}
        {fileDirty && <p>Lưu thay đổi tư liệu trước khi lưu bài.</p>}
        <div className="saveRow"><span>Công khai ngay khi lưu</span>
          <button className="primary" disabled={busy || fileDirty} type="submit">Lưu chuyên đề</button></div>
      </form>
      <aside className="sheet mediaPanel"><h3>Ảnh và video</h3>
        {id ? <MediaPanel key={id} tradition site={{ id, media, deletedAt: null }} busy={busy} lock={lock}
          onDraft={markFile} onRefresh={media => setDraft(old => old && { ...old, media, article: layout(old, media) })}/> :
          <p className="hint">Lưu bài trước khi tải ảnh và video.</p>}
      </aside>
    </div>
  </>;
}
