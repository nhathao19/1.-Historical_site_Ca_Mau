"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { BoundaryMap } from "./boundary-map";
import { catalog, fold, Mismatch, Missing, read, type Catalog, type Commune, type SiteList } from "./catalog";
import { Icon } from "./shell";
import { Photo } from "./photo";
import { hasTraditionReadings } from "./map-labels";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import { buildSuggestionOptions, SearchSuggestions, type SuggestionOption } from "./search-suggestions";
import { isValidSuggestionQuery, safeSiteHref, useSiteSuggestions } from "./use-site-suggestions";
import refreshStyles from "./explorer-refresh.module.css";

const MAX_QUICK_PILLS = 6;
const MAX_COMMUNE_SUGGESTIONS = 6;

export function Explorer() {
  const router = useRouter();
  const listboxId = useId();
  const [data, setData] = useState<Catalog>();
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [revision, setRevision] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const slug = useSearchParams().get("xa");
  const [query, setQuery] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsArmed, setSuggestionsArmed] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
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
    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, signal => catalog(signal))
      .then(result => {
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
      })
      .catch(err => {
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
  const trimmedQuery = query.trim();
  const validSiteQuery = isValidSuggestionQuery(query);
  const siteSuggestions = useSiteSuggestions({
    query,
    enabled: Boolean(data) && !current && suggestionsArmed,
    isComposing,
  });

  useEffect(() => {
    const intent = pendingFocus.current;
    if (!data || !intent) return;
    if (intent === "panel" && currentId) {
      pendingFocus.current = null;
      panel.current?.focus({ preventScroll: true });
      if (matchMedia("(max-width: 1023px)").matches) panel.current?.scrollIntoView({ block: "nearest" });
    } else if (intent === "search" && !currentId) {
      pendingFocus.current = null;
      search.current?.focus({ preventScroll: true });
    }
  }, [data, currentId]);

  if (!data) {
    return (
      <section
        ref={status}
        className="notice panel bg-surface-container-lowest border border-outline-variant rounded p-gutter-lg"
        role="status"
        tabIndex={-1}
      >
        {error || "Đang đối chiếu địa giới…"}
        {error && (
          <button
            type="button"
            className="action"
            onClick={() => {
              setError("");
              setAttempt(n => n + 1);
              status.current?.focus({ preventScroll: true });
            }}
          >
            Thử lại
          </button>
        )}
      </section>
    );
  }

  const sortedRows = [...data.rows].sort(
    (a, b) => b.publishedSiteCount - a.publishedSiteCount || a.name.localeCompare(b.name, "vi"),
  );
  const filtered = sortedRows.filter(row => fold(row.name).includes(fold(query)));
  const communeSuggestions = trimmedQuery.length > 0 ? filtered.slice(0, MAX_COMMUNE_SUGGESTIONS) : [];
  const suggestionOptions = buildSuggestionOptions({
    listboxId,
    communes: communeSuggestions,
    sites: validSiteQuery ? siteSuggestions.items : [],
  });
  const showDropdown =
    suggestionsOpen &&
    !current &&
    trimmedQuery.length > 0 &&
    (suggestionOptions.length > 0 || siteSuggestions.loading || Boolean(siteSuggestions.error) || validSiteQuery);
  const activeOption =
    showDropdown && activeSuggestionIndex >= 0 && activeSuggestionIndex < suggestionOptions.length
      ? suggestionOptions[activeSuggestionIndex]
      : undefined;

  // Real-data quick pills: communes with published sites (plus currently selected commune if not in list).
  const quickPills = sortedRows.filter(row => row.publishedSiteCount > 0).slice(0, MAX_QUICK_PILLS);
  if (current && !quickPills.some(row => row.id === current.id)) {
    quickPills.push(current);
  }

  function closeSuggestions(disarm = false) {
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    if (disarm) setSuggestionsArmed(false);
  }

  function handleSelectSuggestion(option: SuggestionOption) {
    closeSuggestions(true);
    if (option.kind === "commune") {
      choose(option.commune);
      return;
    }
    router.push(safeSiteHref(option.site.slug));
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isComposing) return;
    if (activeOption) {
      handleSelectSuggestion(activeOption);
      return;
    }
    closeSuggestions(true);
    if (validSiteQuery) {
      router.push("/tim-kiem?q=" + encodeURIComponent(trimmedQuery));
    }
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (isComposing || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      if (trimmedQuery.length === 0) return;
      event.preventDefault();
      if (!suggestionsArmed) setSuggestionsArmed(true);
      if (!suggestionsOpen) {
        setSuggestionsOpen(true);
        setActiveSuggestionIndex(0);
        return;
      }
      if (!suggestionOptions.length) {
        setActiveSuggestionIndex(0);
        return;
      }
      setActiveSuggestionIndex(prev => (prev + 1) % suggestionOptions.length);
      return;
    }
    if (event.key === "ArrowUp") {
      if (trimmedQuery.length === 0) return;
      event.preventDefault();
      if (!suggestionsArmed) setSuggestionsArmed(true);
      if (!suggestionsOpen) {
        setSuggestionsOpen(true);
        setActiveSuggestionIndex(suggestionOptions.length > 0 ? suggestionOptions.length - 1 : -1);
        return;
      }
      if (!suggestionOptions.length) return;
      setActiveSuggestionIndex(prev => (prev <= 0 ? suggestionOptions.length - 1 : prev - 1));
      return;
    }
    if (event.key === "Escape") {
      if (suggestionsOpen || activeSuggestionIndex >= 0) {
        event.preventDefault();
        closeSuggestions(false);
      }
      return;
    }
    if (event.key === "Enter" && activeOption) {
      event.preventDefault();
      handleSelectSuggestion(activeOption);
    }
  }

  function choose(row?: Commune) {
    const sameTarget = (row?.id ?? undefined) === currentId;
    const url = new URL(window.location.href);
    if (row) url.searchParams.set("xa", row.slug);
    else url.searchParams.delete("xa");
    window.history.replaceState(null, "", url);
    if (sameTarget) {
      const target = row ? panel.current : search.current;
      target?.focus({ preventScroll: true });
      if (row && matchMedia("(max-width: 1023px)").matches) panel.current?.scrollIntoView({ block: "nearest" });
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

  const pillBase =
    "ward-pill px-gutter-md py-gutter-xs rounded-sm border font-label text-label-md transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-secondary focus-visible:outline-offset-2";
  const pillActive = "border-primary bg-primary text-on-primary";
  const pillInactive = "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-secondary";

  return (
    <div className="workspace grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
      {/* Left Floating Panel: Search, Quick Ward Pills & Results */}
      <aside
        ref={panel}
        className="panel lg:col-span-4 relative z-20 bg-surface-container-lowest border border-outline-variant rounded flex flex-col overflow-visible min-w-0"
        aria-label={current?.name ?? "Danh sách xã, phường"}
        aria-busy={refreshing || undefined}
        tabIndex={-1}
      >
        {/* Refresh Toolbar */}
        <div className={refreshStyles.bar}>
          <button
            ref={refreshBtnRef}
            type="button"
            className={refreshStyles.button}
            disabled={refreshing}
            aria-busy={refreshing || undefined}
            onClick={handleRefresh}
          >
            <Icon name="refresh" className="w-3.5 h-3.5 shrink-0" />
            <span>{refreshing ? "Đang làm mới…" : "Làm mới dữ liệu"}</span>
          </button>
          {refreshError && (
            <p className={refreshStyles.notice} role="status">
              {refreshError}
              <button type="button" className={refreshStyles.retryBtn} onClick={handleRefresh}>
                Thử lại
              </button>
            </p>
          )}
        </div>

        {/* Missing URL slug warning */}
        {slug && !current && (
          <div className={refreshStyles.missingSlug} role="status">
            <span>Không tìm thấy xã, phường đang chọn trong dữ liệu hiện tại.</span>
            <button type="button" className="textBtn" onClick={() => choose()}>
              Về danh sách tất cả xã, phường
            </button>
          </div>
        )}

        {/* Search & Quick Pills (real catalog data, zero hardcode) */}
        <div className="p-gutter-lg border-b border-outline-variant flex flex-col gap-gutter-md bg-surface-container-low">
          {current ? (
            <div className="panelHead flex flex-col gap-gutter-xs">
              <button
                type="button"
                className="textBtn inline-flex items-center gap-gutter-xs font-label text-label-md text-secondary hover:text-primary"
                onClick={() => choose()}
              >
                <Icon name="back" className="w-4 h-4 shrink-0" />
                <span>Tất cả xã, phường</span>
              </button>
              <div className="flex items-baseline justify-between gap-gutter-sm">
                <h2 className="font-headline text-headline-sm text-primary m-0">{current.name}</h2>
                <p className="font-label text-label-md text-secondary tabular-nums m-0 shrink-0">
                  {current.publishedSiteCount} di tích
                </p>
              </div>
            </div>
          ) : (
            <form
              role="search"
              aria-label="Tìm xã, phường hoặc di tích"
              onSubmit={handleSearchSubmit}
              onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  closeSuggestions(true);
                }
              }}
              className="flex flex-col gap-gutter-xs"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-primary">
                  Tìm kiếm xã, phường hoặc di tích
                </span>
                <div className="relative flex items-center">
                  <span
                    className="absolute left-3 text-on-surface-variant pointer-events-none inline-flex"
                    aria-hidden="true"
                  >
                    <Icon name="search" className="w-4 h-4" />
                  </span>
                  <input
                    type="search"
                    role="combobox"
                    ref={search}
                    value={query}
                    autoComplete="off"
                    aria-autocomplete="list"
                    aria-expanded={showDropdown}
                    aria-controls={showDropdown ? listboxId : undefined}
                    aria-activedescendant={activeOption?.id}
                    aria-label="Tìm xã, phường"
                    placeholder="Tìm xã, phường hoặc di tích…"
                    onFocus={() => {
                      if (trimmedQuery.length > 0) {
                        setSuggestionsArmed(true);
                        setSuggestionsOpen(true);
                      }
                    }}
                    onCompositionStart={() => setIsComposing(true)}
                    onCompositionEnd={e => {
                      setIsComposing(false);
                      const next = e.currentTarget.value;
                      const hasText = next.trim().length > 0;
                      setQuery(next);
                      setActiveSuggestionIndex(-1);
                      setSuggestionsArmed(hasText);
                      setSuggestionsOpen(hasText);
                    }}
                    onChange={e => {
                      const next = e.target.value;
                      const hasText = next.trim().length > 0;
                      setQuery(next);
                      setActiveSuggestionIndex(-1);
                      setSuggestionsArmed(hasText);
                      setSuggestionsOpen(hasText);
                    }}
                    onKeyDown={handleSearchKeyDown}
                    className="w-full pl-10 pr-gutter-md py-gutter-sm bg-surface-container-lowest text-on-surface placeholder:text-on-surface-variant border border-outline-variant rounded font-body text-body-md focus:border-secondary focus:ring-1 focus:ring-secondary focus-visible:outline-2 focus-visible:outline-secondary focus-visible:outline-offset-2"
                  />
                  <SearchSuggestions
                    listboxId={listboxId}
                    open={showDropdown}
                    label="Gợi ý xã, phường và di tích"
                    options={suggestionOptions}
                    activeIndex={activeSuggestionIndex}
                    loading={validSiteQuery && siteSuggestions.loading}
                    error={validSiteQuery ? siteSuggestions.error : ""}
                    showEmpty={validSiteQuery && !siteSuggestions.loading && !siteSuggestions.error}
                    emptyMessage="Không có gợi ý di tích. Nhấn Enter để tìm toàn tỉnh."
                    onSelect={handleSelectSuggestion}
                    onHover={setActiveSuggestionIndex}
                  />
                </div>
              </label>
            </form>
          )}

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
              Chọn nhanh địa bàn
            </span>
            <div id="wardPills" className="flex flex-wrap gap-gutter-xs" role="group" aria-label="Chọn nhanh địa bàn">
              <button
                type="button"
                aria-pressed={!current}
                onClick={() => choose()}
                className={`${pillBase} ${!current ? pillActive : pillInactive}`}
              >
                Tất cả ({data.rows.length})
              </button>
              {quickPills.map(row => {
                const active = current?.id === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => choose(row)}
                    className={`${pillBase} ${active ? pillActive : pillInactive}`}
                  >
                    {row.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Results Panel */}
        {current ? (
          <SitePanel key={`${current.id}:${revision}`} row={current} />
        ) : (
          <div className="p-gutter-lg flex-1 flex flex-col gap-gutter-md overflow-y-auto max-h-[520px] min-h-0">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-headline text-headline-sm text-primary m-0">Danh sách xã, phường</h2>
              <span className="font-label text-label-md text-secondary tabular-nums" role="status">
                {filtered.length} xã, phường
              </span>
            </div>

            <ul className="results flex flex-col gap-gutter-xs list-none m-0 p-0">
              {filtered.map(row => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="place w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm bg-surface border border-outline-variant rounded hover:border-secondary hover:bg-surface-container-lowest transition-colors duration-state-change text-left text-on-surface font-label text-label-lg"
                    onClick={() => choose(row)}
                    aria-label={row.name + ", " + row.publishedSiteCount + " di tích"}
                  >
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-sm bg-primary-container text-secondary shrink-0">
                      <Icon name="pin" className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 truncate">{row.name}</span>
                    <span className="ml-auto font-label text-label-md text-primary bg-surface-container-low border border-outline-variant rounded-sm px-gutter-xs py-0.5 tabular-nums shrink-0">
                      {row.publishedSiteCount}
                    </span>
                    <Icon name="next" className="w-4 h-4 text-on-surface-variant shrink-0" />
                  </button>
                </li>
              ))}
              {!filtered.length && (
                <li className="notice bg-surface border border-outline-variant rounded p-gutter-lg">
                  Không tìm thấy xã, phường phù hợp.
                  <button
                    type="button"
                    className="textBtn"
                    onClick={() => {
                      setQuery("");
                      search.current?.focus();
                    }}
                  >
                    Xóa tìm kiếm
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
      </aside>

      {/* Right Map Canvas: Real MapLibre BoundaryMap */}
      <section
        aria-label="Khung bản đồ địa giới"
        className="lg:col-span-8 relative bg-surface-container-low border border-outline-variant rounded min-h-[420px] lg:min-h-[640px] overflow-hidden flex flex-col min-w-0"
      >
        {/* Top Map Status Strip */}
        <div className="relative z-10 px-gutter-lg py-gutter-sm bg-surface-container-lowest border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-secondary inline-block shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md text-primary truncate">
              {current ? `Đang hiển thị: ${current.name}` : `Đang hiển thị: ${data.rows.length} xã, phường`}
            </span>
          </div>
          <span className="font-mono text-mono-sm text-on-surface-variant">
            Bản đồ địa giới Cà Mau • MapLibre
          </span>
        </div>

        {/* Real MapLibre Host (BoundaryMap untouched) */}
        <div className="relative flex-1 flex flex-col min-h-[360px] lg:min-h-[520px]">
          <BoundaryMap data={data} current={current} choose={choose} />
        </div>

        {/* Honest Legend — ONLY what BoundaryMap actually encodes */}
        <div className="px-gutter-lg py-gutter-sm bg-surface-container-lowest border-t border-outline-variant flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-xs">
          <h3 className="font-label text-label-sm text-primary uppercase tracking-wider m-0">
            Chú giải bản đồ
          </h3>
          <ul className="flex flex-wrap items-center gap-x-gutter-md gap-y-gutter-xs font-body text-body-sm text-on-surface-variant list-none m-0 p-0">
            <li className="flex items-center gap-gutter-xs">
              <span
                className="w-3 h-3 rounded-sm inline-block shrink-0 border border-outline-variant"
                style={{ backgroundColor: "#92b493" }}
                aria-hidden="true"
              />
              <span>Ranh giới xã, phường</span>
            </li>
            <li className="flex items-center gap-gutter-xs">
              <span
                className="w-3 h-3 rounded-sm inline-block shrink-0 border border-outline-variant"
                style={{ backgroundColor: "#f4c44d" }}
                aria-hidden="true"
              />
              <span>Đang rê chuột</span>
            </li>
            <li className="flex items-center gap-gutter-xs">
              <span
                className="w-3 h-3 rounded-sm inline-block shrink-0"
                style={{ backgroundColor: "#c52b36", border: "1px solid #871c2c" }}
                aria-hidden="true"
              />
              <span>Địa bàn đang chọn</span>
            </li>
            <li className="flex items-center gap-gutter-xs">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block shrink-0 bg-secondary border border-surface-container-lowest"
                aria-hidden="true"
              />
              <span>Nhãn có di tích / tư liệu</span>
            </li>
            <li className="flex items-center gap-gutter-xs">
              <span
                className="w-2 h-2 rounded-full inline-block shrink-0 bg-primary border border-surface-container-lowest"
                aria-hidden="true"
              />
              <span>Nhãn địa bàn khác</span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}

function SitePanel({ row }: { row: Commune }) {
  const [page, setPage] = useState<SiteList>();
  const [request, setRequest] = useState({ cursor: "" });
  const [phase, setPhase] = useState<"loading" | "done" | "error">("loading");
  const [errorText, setErrorText] = useState("");
  const feedback = useRef<HTMLDivElement>(null);
  const pendingFeedbackFocusRef = useRef(false);

  useLayoutEffect(() => {
    if (!pendingFeedbackFocusRef.current) return;
    pendingFeedbackFocusRef.current = false;
    feedback.current?.focus({ preventScroll: true });
  }, [request, phase]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ limit: "20" });
    if (request.cursor) params.set("cursor", request.cursor);
    const url = "/api/communes/" + encodeURIComponent(row.slug) + "/sites?" + params;
    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, signal => read<SiteList>(url, signal))
      .then(next => {
        if (controller.signal.aborted) return;
        if (next.commune.id !== row.id || next.commune.slug !== row.slug || !Array.isArray(next.items)) {
          throw Error();
        }
        setPage(old => ({ ...next, items: [...(old?.items ?? []), ...next.items] }));
        setErrorText("");
        setPhase("done");
      })
      .catch(err => {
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

  return (
    <div className="results p-gutter-lg flex-1 flex flex-col gap-gutter-md overflow-y-auto max-h-[520px] min-h-0" key={row.id}>
      {hasTraditionReadings(row) && (
        <section className="unitReadings bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm" aria-labelledby="unit-readings">
          <div>
            <h3 id="unit-readings" className="font-headline text-headline-sm text-primary m-0">
              Tư liệu truyền thống đơn vị
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant m-0 mt-gutter-xs">
              Nội dung học tập về truyền thống lực lượng vũ trang Cà Mau, không phải địa điểm tham quan.
            </p>
          </div>
          <Link
            className="siteCard group bg-surface border border-outline-variant rounded p-gutter-md flex items-start gap-gutter-sm hover:-translate-y-0.5 hover:border-secondary transition-transform duration-surface-enter ease-surface-enter no-underline"
            href="/truyen-thong#trung-doan-896"
          >
            <span className="placeholder w-11 h-11 rounded bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0">
              <Icon name="book" className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1 flex flex-col gap-0.5">
              <strong className="font-headline text-title-md text-primary group-hover:text-secondary transition-colors duration-state-change">
                Trung đoàn Bộ binh 896
              </strong>
              <span className="font-body text-body-sm text-on-surface-variant">
                Truyền thống U Minh 2 và tinh thần gắn bó với nhân dân.
              </span>
            </span>
            <Icon name="next" className="w-4 h-4 text-on-surface-variant shrink-0 self-center" />
          </Link>
          <Link
            className="siteCard group bg-surface border border-outline-variant rounded p-gutter-md flex items-start gap-gutter-sm hover:-translate-y-0.5 hover:border-secondary transition-transform duration-surface-enter ease-surface-enter no-underline"
            href="/truyen-thong#llvt-ca-mau"
          >
            <span className="placeholder w-11 h-11 rounded bg-tertiary-container text-on-tertiary-container flex items-center justify-center shrink-0">
              <Icon name="book" className="w-5 h-5" />
            </span>
            <span className="min-w-0 flex-1 flex flex-col gap-0.5">
              <strong className="font-headline text-title-md text-primary group-hover:text-secondary transition-colors duration-state-change">
                LLVT tỉnh Cà Mau
              </strong>
              <span className="font-body text-body-sm text-on-surface-variant">
                Ngày truyền thống và sự tiếp nối sau hợp nhất năm 2025.
              </span>
            </span>
            <Icon name="next" className="w-4 h-4 text-on-surface-variant shrink-0 self-center" />
          </Link>
          <h3 className="siteGroupLabel font-label text-label-sm text-on-surface-variant uppercase tracking-wider m-0 pt-gutter-xs border-t border-outline-variant">
            Di tích, công trình tưởng niệm
          </h3>
        </section>
      )}

      {page?.items.map(site => (
        <Link
          className="siteCard group bg-surface border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs hover:-translate-y-0.5 hover:border-secondary transition-transform duration-surface-enter ease-surface-enter no-underline"
          key={site.id}
          href={"/di-tich/" + encodeURIComponent(site.slug)}
        >
          <div className="flex items-start gap-gutter-sm min-w-0">
            <Photo url={site.coverImageUrl} alt="" />
            <div className="min-w-0 flex-1 flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-xs">
                <span className="font-label text-label-sm text-accent uppercase tracking-wider">Di tích</span>
                <span className="font-label text-label-sm text-on-surface-variant truncate">{row.name}</span>
              </div>
              <strong className="font-headline text-headline-sm text-primary group-hover:text-secondary transition-colors duration-state-change m-0">
                {site.name}
              </strong>
              {site.introduction && (
                <span className="font-body text-body-sm text-on-surface-variant line-clamp-2">
                  {site.introduction}
                </span>
              )}
            </div>
          </div>
          <div className="pt-gutter-xs flex items-center justify-end">
            <span className="font-label text-label-md text-secondary group-hover:text-primary transition-colors duration-state-change">
              Xem bài →
            </span>
          </div>
        </Link>
      ))}

      <div ref={feedback} role="status" className="feedback" tabIndex={-1}>
        {phase === "loading" && "Đang tải di tích…"}
        {phase === "error" && (errorText || "Không thể tải danh sách di tích.")}
        {phase === "done" && !page?.items.length && (
          <div className="notice bg-surface border border-outline-variant rounded p-gutter-lg w-full">
            <Icon name="temple" />
            <strong>Chưa có di tích được đăng tải</strong>
            <p className="m-0">Hãy chọn một xã, phường khác để tiếp tục khám phá.</p>
          </div>
        )}
        {phase !== "loading" && (phase === "error" || page?.nextCursor) && (
          <button
            type="button"
            className="action"
            onClick={() => {
              pendingFeedbackFocusRef.current = true;
              setErrorText("");
              setPhase("loading");
              setRequest({ cursor: page?.nextCursor ?? "" });
            }}
          >
            {phase === "error" ? "Thử lại" : "Xem thêm"}
          </button>
        )}
      </div>
    </div>
  );
}
