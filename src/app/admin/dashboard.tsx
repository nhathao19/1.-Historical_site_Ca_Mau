"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, checkVersion, detail, problem, sites, type Area, type Detail, type Row } from "./client";
import { OfficeIcon, Overview } from "./museum";
import { Editor } from "./editor";
import { isLogoutPending, subscribeLogoutPending } from "./logout-guard";

const defaults = { query: "", communeId: "", includeDeleted: false };
type Filters = typeof defaults;
type Listing = { items: Row[]; nextCursor: string | null };

export function Dashboard() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [listVersion, resetList] = useState(0);
  const [filters, setFilters] = useState(defaults);
  const [editing, setEditing] = useState<Detail | null>();
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const logoutPending = useSyncExternalStore(subscribeLogoutPending, isLogoutPending, () => false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    api<{ data: Area[] }>("/api/communes", "GET", undefined, controller.signal).then(({ body }) => {
      if (controller.signal.aborted) return;
      if (!body.data.length) { setFailed(true); return; }
      setAreas(body.data.sort((a, b) => a.name.localeCompare(b.name, "vi")));
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  function change(site?: Detail | null, message = "") {
    if (isLogoutPending()) return;
    setEditing(site);
    setRevision(n => n + 1);
    setNotice(message);
    requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  }

  const title = editing === undefined ? "Quản trị Di tích & Bài viết" :
    editing === null ? "Thêm di tích" : editing.deletedAt ? "Di tích đã xóa" : "Chỉnh sửa di tích";
  const workspaceTitle = <div>
    <span className="kicker">Không gian biên tập</span>
    <h1 tabIndex={-1} ref={heading}>{title}</h1>
    {editing !== undefined && <p>{editing?.deletedAt ?
      "Di tích đã được ẩn khỏi trang công khai." : "Nội dung được công khai ngay khi lưu."}</p>}
  </div>;

  if (failed || !areas.length) return <>
    <header className="titleRow">{workspaceTitle}</header>
    <div className="sheet center" role="status">
      {failed ? <>Không tải được danh sách xã, phường.
        <button onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Thử lại</button></> : "Đang tải danh sách xã, phường…"}
    </div>
  </>;

  return <fieldset
    disabled={logoutPending}
    aria-busy={logoutPending || undefined}
    style={{ border: 0, margin: 0, padding: 0, minWidth: 0, pointerEvents: logoutPending ? "none" : undefined }}
  >
    <header className="titleRow">
      {workspaceTitle}
      {editing === undefined && <button className="primary" onClick={() => change(null)}>
        <span aria-hidden="true">＋</span> Thêm di tích
      </button>}
    </header>
    {notice && <p role="status" className="success">{notice}</p>}
    {editing === undefined ? <div className="catalogue">
      <div className="filters">
        <h2>Danh mục di tích</h2>
        <label className="search">
          <span className="sr-only">Tên di tích</span>
          <OfficeIcon name="search"/>
          <input type="search" placeholder="Tìm theo tên…" maxLength={240} value={filters.query}
            onChange={e => setFilters({ ...filters, query: e.target.value })}/>
        </label>
        <div className="filterTools">
          <label>
            <span className="sr-only">Xã, phường</span>
            <select value={filters.communeId} onChange={e => setFilters({ ...filters, communeId: e.target.value })}>
              <option value="">Tất cả xã, phường ({areas.length})</option>
              {areas.map(area => <option key={area.id} value={area.id}>{area.name}</option>)}
            </select>
          </label>
          <label className="tick"><input type="checkbox" checked={filters.includeDeleted}
            onChange={e => setFilters({ ...filters, includeDeleted: e.target.checked })}/>Gồm cả đã xóa</label>
          <button onClick={() => { setFilters(defaults); resetList(n => n + 1); setNotice(""); }}>Đặt lại</button>
        </div>
      </div>
      <SiteRows key={JSON.stringify([filters, listVersion])} filters={filters} open={change}
        removed={message => { setNotice(message); resetList(n => n + 1); }}/>
    </div> : <Editor key={revision} onDirty={() => setNotice("")} site={editing} areas={areas} change={change}/>}
  </fieldset>;
}

function SiteRows({ filters, open, removed }: {
  filters: Filters; open: (site: Detail) => void; removed: (message: string) => void;
}) {
  const [list, setList] = useState<Listing>();
  const [request, setRequest] = useState({ cursor: "" });
  const [stage, setStage] = useState<"loading" | "error" | "done">("loading");
  const [busy, setBusy] = useState("");
  const logoutPending = useSyncExternalStore(subscribeLogoutPending, isLogoutPending, () => false);
  const [error, setError] = useState("");
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ limit: "20", includeDeleted: String(filters.includeDeleted) });
      if (filters.query.trim()) params.set("query", filters.query.trim());
      if (filters.communeId) params.set("communeId", filters.communeId);
      if (request.cursor) params.set("cursor", request.cursor);
      try {
        const { body } = await api<Listing>(sites + "?" + params, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        setList(old => ({ ...body, items: [...(old?.items ?? []), ...body.items] }));
        setStage("done");
      } catch (err) {
        if (!controller.signal.aborted) { setStage("error"); setError(problem(err).message); }
      }
    }, filters.query && !request.cursor ? 250 : 0);
    return () => { active.current = false; clearTimeout(timer); controller.abort(); };
  }, [filters, request]);

  async function action(row: Row, deleting: boolean) {
    if (busy || logoutPending || isLogoutPending() || (deleting && !window.confirm("Xóa “" + row.name + "”? Di tích sẽ bị ẩn ngay và các tệp sẽ được yêu cầu xóa."))) return;
    setBusy(row.id); setError("");
    try {
      if (!deleting) {
        const site = await detail(row.id);
        if (active.current) open(site);
      } else {
        await checkVersion(row);
        const { status } = await api(sites + "/" + row.id, "DELETE");
        removed(status === 202 ? "Đã ẩn di tích. Tệp đang chờ xóa. Chọn “Gồm cả đã xóa” để thử lại." : "Đã xóa di tích.");
      }
    } catch (err) { setError(problem(err).message); }
    finally { setBusy(""); }
  }

  const items = list?.items;
  return <>
    <Overview cards={[
      ["Hồ sơ di tích", items?.length ?? null, "Trong kết quả đã tải"],
      ["Đang công khai", items?.filter(row => !row.deletedAt).length ?? null, "Trong kết quả đã tải"],
      ["Xã, phường", items ? new Set(items.map(row => row.communeId)).size : null, "Có trong danh sách này"],
    ]}/>
    {error && <p role="alert">{error}</p>}
    {list && list.items.length > 0 && <div className="sheet tableFrame"><table>
      <caption className="sr-only">Danh sách di tích</caption>
      <thead><tr><th>Di tích</th><th>Xã, phường</th><th>Trạng thái</th><th>Cập nhật</th><th>Thao tác</th></tr></thead>
      <tbody>{list.items.map(row => <tr key={row.id}>
        <td><strong>{row.name}</strong></td><td>{row.commune.name}</td>
        <td><span className={row.deletedAt ? "badge muted" : "badge"}>{row.deletedAt ? "Đã xóa" : "Công khai"}</span></td>
        <td><time dateTime={row.updatedAt}>{new Date(row.updatedAt).toLocaleDateString("vi-VN")}</time></td>
        <td><div className="buttons">
          <button onClick={() => action(row, false)} disabled={!!busy} aria-label={(row.deletedAt ? "Xem " : "Sửa ") + row.name}>
            {busy === row.id ? "Đang xử lý…" : row.deletedAt ? "Xem" : "Sửa"}
          </button>
          {!row.deletedAt && <button className="danger" disabled={!!busy} aria-label={"Xóa " + row.name}
            onClick={() => action(row, true)}>Xóa</button>}
        </div></td>
      </tr>)}</tbody>
    </table></div>}
    <div className="listFoot">
      <span role="status">{stage === "loading" ? "Đang tải di tích…" :
        list?.items.length ? "Đang hiển thị " + list.items.length + " di tích" :
          stage === "done" ? "Không có di tích phù hợp." : ""}</span>
      {stage !== "loading" && (stage === "error" || list?.nextCursor || error) &&
        <button disabled={!!busy} onClick={() => {
          const reset = stage === "done" && !!error;
          if (reset) setList(undefined);
          setError(""); setStage("loading"); setRequest({ cursor: reset ? "" : list?.nextCursor ?? "" });
        }}>{stage === "error" ? "Thử lại" : error ? "Tải lại danh sách" : "Xem thêm"}</button>}
    </div>
  </>;
}
