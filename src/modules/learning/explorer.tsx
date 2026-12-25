"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BoundaryMap } from "./boundary-map";
import { catalog, fold, Mismatch, Missing, read, type Catalog, type Commune, type SiteList } from "./catalog";
import { Icon } from "./shell";
import { Photo } from "./photo";
import { hasTraditionReadings } from "./map-labels";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import refreshStyles from "./explorer-refresh.module.css";

export function Explorer() {
  const [data, setData] = useState<Catalog>();
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [revision, setRevision] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const slug = useSearchParams().get("xa");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  const status = useRef<HTMLElement>(null);
  const pendingFocus = useRef<"panel" | "search" | null>(null);
  const refreshingRef = useRef(false);
  const isRefreshRef = useRef(false);
  const refreshBtnRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const isRefresh = isRefreshRef.current;
    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, signal => catalog(signal)).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setError("");
      setRefreshError("");
      if (isRefresh) {
        setRevision(n => n + 1);
        requestAnimationFrame(() => refreshBtnRef.current?.focus({ preventScroll: true }));
      }
      setRefreshing(false);
      refreshingRef.current = false;
      isRefreshRef.current = false;
    }).catch(err => {
      if (controller.signal.aborted) return;
      if (err instanceof Mismatch) {
        setData(undefined);
        setRefreshError("");
        setError("Địa giới và danh sách xã, phường không khớp. Tạm dừng tra cứu để tránh nhầm địa bàn.");
      } else if (isRefresh) {
        setRefreshError(
          err instanceof RequestTimeoutError
            ? "Quá thời gian làm mới dữ liệu. Đang giữ dữ liệu cũ chưa cập nhật."
            : err instanceof Missing
              ? "Không tìm thấy dữ liệu bản đồ hoặc danh sách xã, phường (404). Đang giữ dữ liệu cũ chưa cập nhật."
              : "Không thể làm mới dữ liệu. Đang giữ dữ liệu cũ chưa cập nhật.",
        );
      } else {
        setError(
          err instanceof RequestTimeoutError
            ? "Quá thời gian tải bản đồ và danh sách xã, phường. Hãy thử lại."
            : err instanceof Missing
              ? "Không tìm thấy dữ liệu bản đồ hoặc danh sách xã, phường (404). Hãy thử lại."
              : "Không thể tải bản đồ và danh sách xã, phường. Hãy kiểm tra kết nối.",
        );
      }
      setRefreshing(false);
      refreshingRef.current = false;
      isRefreshRef.current = false;
    });
    return () => controller.abort();
  }, [attempt]);

  const current = data?.rows.find(row => row.slug === slug);
  const currentId = current?.id;
  useEffect(() => {
    const intent = pendingFocus.current;
    if (!data || !intent) return;
    if (intent === "panel" && currentId) {
      pendingFocus.current = null;
      panel.current?.focus({ preventScroll: true });
      if (matchMedia("(max-width: 800px)").matches) panel.current?.scrollIntoView({ block: "nearest" });
    } else if (intent === "search" && !currentId) {
      pendingFocus.current = null;
      search.current?.focus({ preventScroll: true });
    }
  }, [data, currentId]);

  if (!data) return <section ref={status} className="notice panel" role="status" tabIndex={-1}>{error || "Đang đối chiếu địa giới…"}
    {error && <button className="action" onClick={() => {
      setError(""); setAttempt(n => n + 1); status.current?.focus({ preventScroll: true });
    }}>Thử lại</button>}
  </section>;
  const filtered = data.rows.filter(row => fold(row.name).includes(fold(query)))
    .sort((a, b) => b.publishedSiteCount - a.publishedSiteCount || a.name.localeCompare(b.name, "vi"));
  function choose(row?: Commune) {
    const sameTarget = (row?.id ?? undefined) === currentId;
    const url = new URL(window.location.href);
    if (row) url.searchParams.set("xa", row.slug);
    else url.searchParams.delete("xa");
    window.history.replaceState(null, "", url);
    if (sameTarget) {
      const target = row ? panel.current : search.current;
      target?.focus({ preventScroll: true });
      if (row && matchMedia("(max-width: 800px)").matches) panel.current?.scrollIntoView({ block: "nearest" });
      return;
    }
    pendingFocus.current = row ? "panel" : "search";
  }
  function handleRefresh() {
    if (refreshingRef.current || refreshing) return;
    refreshingRef.current = true;
    isRefreshRef.current = true;
    setRefreshing(true);
    setRefreshError("");
    setAttempt(n => n + 1);
  }
  return <div className="workspace">
    <BoundaryMap data={data} current={current} choose={choose}/>
    <section ref={panel} className="panel" aria-label={current?.name ?? "Danh sách xã, phường"} aria-busy={refreshing || undefined} tabIndex={-1}>
      <div className={refreshStyles.bar}>
        <button
          ref={refreshBtnRef}
          type="button"
          className={refreshStyles.button}
          disabled={refreshing}
          aria-busy={refreshing || undefined}
          onClick={handleRefresh}
        >
          {refreshing ? "Đang làm mới…" : "Làm mới dữ liệu"}
        </button>
        {refreshError && <p className={refreshStyles.notice} role="status">
          {refreshError}
          <button type="button" className={refreshStyles.retryBtn} onClick={handleRefresh}>Thử lại</button>
        </p>}
      </div>
      {slug && !current && <div className={refreshStyles.missingSlug} role="status">
        <span>Không tìm thấy xã, phường đang chọn trong dữ liệu hiện tại.</span>
        <button type="button" className="textBtn" onClick={() => choose()}>Về danh sách tất cả xã, phường</button>
      </div>}
      {current ? <SitePanel key={`${current.id}:${revision}`} row={current} back={() => choose()}/> : <>
        <div className="panelHead">
          <h2>Danh sách xã, phường</h2>
          <label className="search"><Icon name="search"/>
            <input type="search" ref={search} value={query} onChange={e => setQuery(e.target.value)}
              placeholder="Tìm xã, phường…" aria-label="Tìm xã, phường"/>
          </label>
          <p className="meta" role="status">{filtered.length} xã, phường <span>Số di tích</span></p>
        </div>
        <ul className="results">
          {filtered.map(row => <li key={row.id}>
            <button className="place" onClick={() => choose(row)} aria-label={row.name + ", " + row.publishedSiteCount + " di tích"}>
              <span className="pin"><Icon name="pin"/></span>{row.name}
              <span className="count">{row.publishedSiteCount}</span><Icon name="next"/>
            </button>
          </li>)}
          {!filtered.length && <li className="notice">Không tìm thấy xã, phường phù hợp.
            <button className="textBtn" onClick={() => { setQuery(""); search.current?.focus(); }}>Xóa tìm kiếm</button>
          </li>}
        </ul>
      </>}
    </section>
  </div>;
}

function SitePanel({ row, back }: { row: Commune; back: () => void }) {
  const [page, setPage] = useState<SiteList>();
  const [request, setRequest] = useState({ cursor: "" });
  const [phase, setPhase] = useState<"loading" | "done" | "error">("loading");
  const [errorText, setErrorText] = useState("");
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "20" });
    if (request.cursor) params.set("cursor", request.cursor);
    const url = "/api/communes/" + encodeURIComponent(row.slug) + "/sites?" + params;
    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, signal => read<SiteList>(url, signal))
      .then(next => {
        if (controller.signal.aborted) return;
        if (next.commune.id !== row.id || next.commune.slug !== row.slug || !Array.isArray(next.items)) throw Error();
        setPage(old => ({ ...next, items: [...(old?.items ?? []), ...next.items] }));
        setErrorText("");
        setPhase("done");
      }).catch(err => {
        if (controller.signal.aborted) return;
        setErrorText(
          err instanceof RequestTimeoutError
            ? "Quá thời gian tải danh sách di tích. Hãy thử lại."
            : err instanceof Missing
              ? "Không tìm thấy dữ liệu di tích của xã, phường này (404)."
              : "Không thể tải danh sách di tích.",
        );
        setPhase("error");
      });
    return () => controller.abort();
  }, [request, row]);

  return <>
    <div className="panelHead">
      <button className="textBtn" onClick={back}><Icon name="back"/> Tất cả xã, phường</button>
      <h2>{row.name}</h2><p>{row.publishedSiteCount} di tích</p>
    </div>
    <div className="results" key={row.id}>
      {hasTraditionReadings(row) && <section className="unitReadings" aria-labelledby="unit-readings">
        <h3 id="unit-readings">Tư liệu truyền thống đơn vị</h3>
        <p>Nội dung học tập về truyền thống lực lượng vũ trang Cà Mau, không phải địa điểm tham quan.</p>
        <Link className="siteCard" href="/truyen-thong#trung-doan-896">
          <span className="placeholder"><Icon name="book"/></span>
          <span><strong>Trung đoàn Bộ binh 896</strong><span>Truyền thống U Minh 2 và tinh thần gắn bó với nhân dân.</span></span>
          <Icon name="next"/>
        </Link>
        <Link className="siteCard" href="/truyen-thong#llvt-ca-mau">
          <span className="placeholder"><Icon name="book"/></span>
          <span><strong>LLVT tỉnh Cà Mau</strong><span>Ngày truyền thống và sự tiếp nối sau hợp nhất năm 2025.</span></span>
          <Icon name="next"/>
        </Link>
        <h3 className="siteGroupLabel">Di tích, công trình tưởng niệm</h3>
      </section>}
      {page?.items.map(site => <Link className="siteCard" key={site.id} href={"/di-tich/" + encodeURIComponent(site.slug)}>
        <Photo url={site.coverImageUrl} alt=""/>
        <span><strong>{site.name}</strong>{site.introduction && <span>{site.introduction}</span>}</span>
        <Icon name="next"/>
      </Link>)}
      <div ref={feedback} role="status" className="feedback" tabIndex={-1}>
        {phase === "loading" && "Đang tải di tích…"}
        {phase === "error" && (errorText || "Không thể tải danh sách di tích.")}
        {phase === "done" && !page?.items.length && <div className="notice">
          <Icon name="temple"/><strong>Chưa có di tích được đăng tải</strong>
          <p>Hãy chọn một xã, phường khác để tiếp tục khám phá.</p>
        </div>}
        {phase !== "loading" && (phase === "error" || page?.nextCursor) &&
          <button className="action" onClick={() => {
            setErrorText(""); setPhase("loading"); setRequest({ cursor: page?.nextCursor ?? "" });
            feedback.current?.focus({ preventScroll: true });
          }}>{phase === "error" ? "Thử lại" : "Xem thêm"}</button>}
      </div>
    </div>
  </>;
}
