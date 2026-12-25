"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "./shell";
import { Photo } from "./photo";
import { parseCollectionsPayload } from "./heritage-collections-validation";
import type { HeritageCollectionItem, HeritageTheme } from "../sites/heritage-collections";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import { parseSearchPayload, type SearchItem, type SearchPayload } from "./site-search-validation";
import { buildSuggestionOptions, SearchSuggestions, type SuggestionOption } from "./search-suggestions";
import {
  isValidSuggestionQuery,
  safeSiteHref,
  useSiteSuggestions,
  validateSearchQuery,
} from "./use-site-suggestions";
import styles from "./site-search.module.css";

const PAGE_SIZE = 20;
const MAX_QUICK_SUGGESTIONS = 4;

type SearchPhase = "idle" | "invalid" | "loading" | "done" | "error";
type EnrichmentPhase = "idle" | "loading" | "done" | "error";

type ThemeOption = {
  value: HeritageTheme;
  label: string;
};

type EnrichmentState = {
  phase: EnrichmentPhase;
  bySlug: Map<string, HeritageCollectionItem>;
  themes: ThemeOption[];
  quickSuggestions: string[];
};

const EMPTY_ENRICHMENT: EnrichmentState = {
  phase: "idle",
  bySlug: new Map(),
  themes: [],
  quickSuggestions: [],
};

const THEME_FALLBACK_LABEL = "Chưa phân loại";

export function SiteSearch() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("q") ?? "";
  const listboxId = useId();

  const [input, setInput] = useState(initialParam);
  const [submittedQuery, setSubmittedQuery] = useState(initialParam.trim());
  const [phase, setPhase] = useState<SearchPhase>("idle");
  const [errorText, setErrorText] = useState("");
  const [result, setResult] = useState<SearchPayload>({ items: [], total: 0 });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Filters
  const [selectedLocation, setSelectedLocation] = useState("all");
  const [selectedTopic, setSelectedTopic] = useState("all");

  // Live suggestions state
  const [isComposing, setIsComposing] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionsArmed, setSuggestionsArmed] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);

  // One-time enrichment from public /api/heritage-collections
  const [enrichment, setEnrichment] = useState<EnrichmentState>(EMPTY_ENRICHMENT);
  const enrichmentStartedRef = useRef(false);

  const controllerRef = useRef<AbortController | null>(null);
  const inFlightQueryRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validSuggestionQuery = isValidSuggestionQuery(input);
  const liveSuggestions = useSiteSuggestions({
    query: input,
    enabled: suggestionsArmed,
    isComposing,
  });

  const suggestionOptions = useMemo(
    () =>
      buildSuggestionOptions({
        listboxId,
        sites: validSuggestionQuery ? liveSuggestions.items : [],
      }),
    [listboxId, validSuggestionQuery, liveSuggestions.items],
  );

  const showDropdown =
    suggestionsOpen &&
    validSuggestionQuery &&
    (suggestionOptions.length > 0 || liveSuggestions.loading || Boolean(liveSuggestions.error) || true);

  const activeOption =
    showDropdown && activeSuggestionIndex >= 0 && activeSuggestionIndex < suggestionOptions.length
      ? suggestionOptions[activeSuggestionIndex]
      : undefined;

  // One-time guarded load of /api/heritage-collections for real quick suggestions, topic filter, intro & covers.
  useEffect(() => {
    if (enrichmentStartedRef.current) return;
    enrichmentStartedRef.current = true;
    const controller = new AbortController();

    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, async signal => {
      const res = await fetch("/api/heritage-collections", { signal, cache: "no-store" });
      if (!res.ok) throw new Error("enrichment_failed");
      const data: unknown = await res.json().catch(() => null);
      return parseCollectionsPayload(data);
    })
      .then(payload => {
        if (controller.signal.aborted) return;
        const bySlug = new Map<string, HeritageCollectionItem>();
        const quickSet = new Set<string>();
        const themeMap = new Map<HeritageTheme, string>();

        for (const item of payload.items) {
          bySlug.set(item.slug, item);
          if (quickSet.size < MAX_QUICK_SUGGESTIONS && item.name.trim().length >= 2) {
            quickSet.add(item.name.trim());
          }
          if (!themeMap.has(item.theme)) {
            themeMap.set(item.theme, item.themeLabel || THEME_FALLBACK_LABEL);
          }
        }
        for (const opt of payload.options.themes) {
          if (!themeMap.has(opt.value)) {
            themeMap.set(opt.value, opt.label);
          }
        }

        const themes: ThemeOption[] = Array.from(themeMap.entries()).map(([value, label]) => ({
          value,
          label,
        }));

        setEnrichment({
          phase: "done",
          bySlug,
          themes,
          quickSuggestions: Array.from(quickSet),
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setEnrichment({
          phase: "error",
          bySlug: new Map(),
          themes: [],
          quickSuggestions: [],
        });
      });

    return () => {
      controller.abort();
      enrichmentStartedRef.current = false;
    };
  }, []);

  const runSearch = useCallback((rawQuery: string, force = false) => {
    const validationError = validateSearchQuery(rawQuery);
    if (validationError) {
      controllerRef.current?.abort();
      controllerRef.current = null;
      inFlightQueryRef.current = null;
      requestSeqRef.current += 1;
      setSubmittedQuery(rawQuery.trim());
      setResult({ items: [], total: 0 });
      setVisibleCount(PAGE_SIZE);
      setSelectedLocation("all");
      setSelectedTopic("all");
      setErrorText(validationError);
      setPhase("invalid");
      return;
    }

    const trimmed = rawQuery.trim();
    if (!force && controllerRef.current && inFlightQueryRef.current === trimmed) {
      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    inFlightQueryRef.current = trimmed;
    const seq = ++requestSeqRef.current;

    setSubmittedQuery(trimmed);
    setSelectedLocation("all");
    setSelectedTopic("all");
    setErrorText("");
    setPhase("loading");

    const params = new URLSearchParams({ q: trimmed });
    const url = "/api/site-search?" + params.toString();

    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, async signal => {
      const res = await fetch(url, { signal, cache: "no-store" });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof (data as { error?: { message?: unknown } }).error?.message === "string"
            ? (data as { error: { message: string } }).error.message
            : "Không thể tìm kiếm di tích. Vui lòng thử lại.";
        throw new Error(message);
      }
      return parseSearchPayload(data);
    })
      .then(payload => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        controllerRef.current = null;
        inFlightQueryRef.current = null;
        setResult(payload);
        setVisibleCount(PAGE_SIZE);
        setErrorText("");
        setPhase("done");
      })
      .catch(err => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        controllerRef.current = null;
        inFlightQueryRef.current = null;
        if (err instanceof RequestTimeoutError) {
          setErrorText("Quá thời gian tìm kiếm di tích. Vui lòng thử lại.");
        } else if (err instanceof Error && err.message) {
          setErrorText(err.message);
        } else {
          setErrorText("Không thể tìm kiếm di tích. Vui lòng kiểm tra kết nối.");
        }
        setPhase("error");
      });
  }, []);

  useEffect(() => {
    if (initialParam.trim()) {
      const frame = requestAnimationFrame(() => runSearch(initialParam));
      return () => {
        cancelAnimationFrame(frame);
        controllerRef.current?.abort();
        controllerRef.current = null;
        inFlightQueryRef.current = null;
      };
    }
    return () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
      inFlightQueryRef.current = null;
    };
    // Run only once for initial URL ?q= parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateUrl(query: string) {
    const url = new URL(window.location.href);
    const trimmed = query.trim();
    if (trimmed) url.searchParams.set("q", trimmed);
    else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  }

  function closeSuggestions(disarm = false) {
    setSuggestionsOpen(false);
    setActiveSuggestionIndex(-1);
    if (disarm) setSuggestionsArmed(false);
  }

  function handleSelectSuggestion(option: SuggestionOption) {
    closeSuggestions(true);
    if (option.kind === "site") {
      router.push(safeSiteHref(option.site.slug));
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isComposing) return;
    if (activeOption) {
      handleSelectSuggestion(activeOption);
      return;
    }
    closeSuggestions(true);
    updateUrl(input);
    runSearch(input);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (isComposing || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") {
      if (!validSuggestionQuery) return;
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
      if (!validSuggestionQuery) return;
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

  function handleQuickSuggestion(value: string) {
    closeSuggestions(true);
    setInput(value);
    updateUrl(value);
    runSearch(value);
  }

  function handleRetry() {
    runSearch(submittedQuery || input, true);
    feedbackRef.current?.focus({ preventScroll: true });
  }

  function handleShowMore() {
    setVisibleCount(count => count + PAGE_SIZE);
    feedbackRef.current?.focus({ preventScroll: true });
  }

  function handleResetFilters() {
    setSelectedLocation("all");
    setSelectedTopic("all");
    setVisibleCount(PAGE_SIZE);
  }

  function handleResetAll() {
    closeSuggestions(true);
    setInput("");
    setSubmittedQuery("");
    setSelectedLocation("all");
    setSelectedTopic("all");
    setResult({ items: [], total: 0 });
    setVisibleCount(PAGE_SIZE);
    setErrorText("");
    setPhase("idle");
    updateUrl("");
    inputRef.current?.focus({ preventScroll: true });
  }

  // Derive location options strictly from current search results.
  const locationOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of result.items) {
      if (!map.has(item.commune.slug)) {
        map.set(item.commune.slug, item.commune.name);
      }
    }
    return Array.from(map.entries())
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }, [result.items]);

  // Apply active location & topic filters over search results.
  const filteredItems = useMemo(() => {
    return result.items.filter(item => {
      if (selectedLocation !== "all" && item.commune.slug !== selectedLocation) {
        return false;
      }
      if (selectedTopic !== "all") {
        const meta = enrichment.bySlug.get(item.slug);
        const itemTheme = meta?.theme ?? "unclassified";
        if (itemTheme !== selectedTopic) {
          return false;
        }
      }
      return true;
    });
  }, [result.items, selectedLocation, selectedTopic, enrichment.bySlug]);

  const hasActiveFilter = selectedLocation !== "all" || selectedTopic !== "all";
  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMore = visibleCount < filteredItems.length;

  function themeChipClass(theme: HeritageTheme | undefined): string {
    switch (theme) {
      case "history":
        return styles.themeHistory;
      case "culture":
        return styles.themeCulture;
      case "architecture":
        return styles.themeArchitecture;
      case "person":
        return styles.themePerson;
      default:
        return styles.resultThemeFallback;
    }
  }

  function renderResultCard(item: SearchItem) {
    const meta = enrichment.bySlug.get(item.slug);
    const themeLabel = meta?.themeLabel ?? THEME_FALLBACK_LABEL;
    const coverUrl = meta?.coverImageUrl ?? null;
    const introText = meta?.introduction ?? null;

    return (
      <li className={styles.resultItem} key={item.slug}>
        <article className={styles.resultCard}>
          <div className={styles.resultMedia}>
            <Photo url={coverUrl} alt="" />
          </div>
          <div className={styles.resultContent}>
            <div className={styles.resultMetaRow}>
              <span className={`${styles.resultThemeBadge} ${themeChipClass(meta?.theme)}`}>
                {themeLabel}
              </span>
              <span className={styles.resultCommune}>• {item.commune.name}</span>
            </div>
            <h3 className={styles.resultTitle}>
              <Link className={styles.resultTitleLink} href={safeSiteHref(item.slug)}>
                {item.name}
              </Link>
            </h3>
            {introText ? (
              <p className={styles.resultIntro}>{introText}</p>
            ) : (
              <p className={styles.resultIntroMuted}>
                Chưa có mô tả tóm tắt. Mở bài chi tiết để xem tư liệu đầy đủ.
              </p>
            )}
            <div className={styles.resultActionRow}>
              <Link className={styles.resultLink} href={safeSiteHref(item.slug)}>
                <span>Xem bài chi tiết</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </article>
      </li>
    );
  }

  return (
    <div className={styles.page}>
      {/* Stitch Search Hero Box */}
      <section className={styles.heroCard} aria-labelledby="search-page-title">
        <div className={styles.heroCopy}>
          <span className={styles.heroEyebrow}>Tra cứu tư liệu giáo dục</span>
          <h1 id="search-page-title" className={styles.heroTitle}>
            Tìm kiếm Di tích &amp; Bài viết
          </h1>
          <p className={styles.heroIntro}>
            Nhập tên di tích, phường/xã hoặc chủ đề văn hóa để tra cứu nhanh trong kho lưu trữ công khai.
          </p>
        </div>

        <form
          className={styles.form}
          onSubmit={handleSubmit}
          onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              closeSuggestions(true);
            }
          }}
          role="search"
          aria-label="Tìm kiếm di tích toàn tỉnh"
        >
          <div className={styles.controls}>
            <div className={styles.inputWrap}>
              <div className={styles.inputField}>
                <span className={styles.inputIcon} aria-hidden="true">
                  <Icon name="search" className="w-5 h-5" />
                </span>
                <input
                  ref={inputRef}
                  id="site-search-input"
                  className={styles.input}
                  type="search"
                  role="combobox"
                  name="q"
                  value={input}
                  maxLength={100}
                  autoComplete="off"
                  aria-label="Tên di tích hoặc xã, phường"
                  aria-autocomplete="list"
                  aria-expanded={showDropdown}
                  aria-controls={showDropdown ? listboxId : undefined}
                  aria-activedescendant={activeOption?.id}
                  onFocus={() => {
                    if (isValidSuggestionQuery(input)) {
                      setSuggestionsArmed(true);
                      setSuggestionsOpen(true);
                    }
                  }}
                  onCompositionStart={() => setIsComposing(true)}
                  onCompositionEnd={e => {
                    setIsComposing(false);
                    const next = e.currentTarget.value;
                    const valid = isValidSuggestionQuery(next);
                    setInput(next);
                    setActiveSuggestionIndex(-1);
                    setSuggestionsArmed(valid);
                    setSuggestionsOpen(valid);
                  }}
                  onChange={e => {
                    const next = e.target.value;
                    const valid = isValidSuggestionQuery(next);
                    setInput(next);
                    setActiveSuggestionIndex(-1);
                    setSuggestionsArmed(valid);
                    setSuggestionsOpen(valid);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Ví dụ: Đất Mũi, U Minh, Năm Căn…"
                />
              </div>
              <SearchSuggestions
                listboxId={listboxId}
                open={showDropdown}
                label="Gợi ý di tích"
                options={suggestionOptions}
                activeIndex={activeSuggestionIndex}
                loading={liveSuggestions.loading}
                error={liveSuggestions.error}
                showEmpty={!liveSuggestions.loading && !liveSuggestions.error}
                dropdownClassName={styles.mobileFlowDropdown}
                onSelect={handleSelectSuggestion}
                onHover={setActiveSuggestionIndex}
              />
            </div>

            <button className={styles.submitBtn} type="submit">
              <Icon name="search" className="w-4 h-4 shrink-0" />
              <span>Tìm di tích</span>
            </button>
          </div>
          <p className={styles.hint}>
            Hỗ trợ gõ có dấu hoặc không dấu, chữ hoa/thường và nhiều khoảng trắng (2–100 ký tự).
          </p>
        </form>

        {/* Real-data Quick Suggestions (omitted when enrichment has no items) */}
        {enrichment.quickSuggestions.length > 0 && (
          <div className={styles.quickRow} aria-label="Gợi ý nhanh từ dữ liệu công khai">
            <span className={styles.quickLabel}>Gợi ý nhanh:</span>
            {enrichment.quickSuggestions.map(term => (
              <button
                key={term}
                type="button"
                className={styles.quickChip}
                onClick={() => handleQuickSuggestion(term)}
              >
                {term}
              </button>
            ))}
          </div>
        )}

        {enrichment.phase === "error" && (
          <p className={styles.enrichmentFallback} role="status">
            Chưa tải được dữ liệu chủ đề, mô tả và ảnh minh họa. Bạn vẫn có thể tìm kiếm toàn bộ di tích công khai.
          </p>
        )}
      </section>

      {/* Stitch Filters + Results Grid */}
      <section className={styles.contentGrid}>
        {/* Left Filters Sidebar */}
        <aside className={styles.sidebar} aria-label="Bộ lọc kết quả tìm kiếm">
          <div className={styles.sidebarHeader}>
            <h2 className={styles.sidebarTitle}>Bộ lọc</h2>
            <button
              type="button"
              className={styles.resetLinkBtn}
              onClick={handleResetFilters}
              disabled={!hasActiveFilter}
            >
              Đặt lại
            </button>
          </div>

          <fieldset className={styles.fieldset}>
            <legend className={styles.legend}>Địa phương</legend>
            <label className={styles.radioLabel}>
              <input
                type="radio"
                name="searchLocation"
                value="all"
                checked={selectedLocation === "all"}
                onChange={() => {
                  setSelectedLocation("all");
                  setVisibleCount(PAGE_SIZE);
                }}
              />
              <span>Tất cả địa phương</span>
            </label>
            {locationOptions.map(loc => (
              <label key={loc.slug} className={styles.radioLabel}>
                <input
                  type="radio"
                  name="searchLocation"
                  value={loc.slug}
                  checked={selectedLocation === loc.slug}
                  onChange={() => {
                    setSelectedLocation(loc.slug);
                    setVisibleCount(PAGE_SIZE);
                  }}
                />
                <span>{loc.name}</span>
              </label>
            ))}
            {phase === "done" && locationOptions.length === 0 && (
              <p className={styles.filterEmptyNote}>Chưa có địa phương trong kết quả.</p>
            )}
          </fieldset>

          <fieldset className={`${styles.fieldset} ${styles.fieldsetBorder}`}>
            <legend className={styles.legend}>Chủ đề</legend>
            <label className={styles.radioLabel}>
              <input
                type="radio"
                name="searchTopic"
                value="all"
                checked={selectedTopic === "all"}
                onChange={() => {
                  setSelectedTopic("all");
                  setVisibleCount(PAGE_SIZE);
                }}
              />
              <span>Tất cả chủ đề</span>
            </label>
            {enrichment.themes.map(theme => (
              <label key={theme.value} className={styles.radioLabel}>
                <input
                  type="radio"
                  name="searchTopic"
                  value={theme.value}
                  checked={selectedTopic === theme.value}
                  onChange={() => {
                    setSelectedTopic(theme.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                />
                <span>{theme.label}</span>
              </label>
            ))}
            {enrichment.phase === "error" && (
              <p className={styles.filterEmptyNote}>Chưa tải được danh sách chủ đề.</p>
            )}
          </fieldset>
        </aside>

        {/* Right Results Column */}
        <div className={styles.resultsCol}>
          <div className={styles.resultsHeader}>
            <h2 className={styles.resultsHeading}>Kết quả tìm kiếm</h2>
            {phase === "done" && (
              <span className={styles.resultsCount} role="status">
                {result.total === 0
                  ? `Không tìm thấy di tích phù hợp với “${submittedQuery}”.`
                  : hasActiveFilter
                    ? `${filteredItems.length}/${result.total} di tích phù hợp sau khi lọc “${submittedQuery}”`
                    : `${result.total} di tích phù hợp với “${submittedQuery}” (đang hiển thị ${visibleItems.length}/${result.total})`}
              </span>
            )}
          </div>

          {phase === "done" && visibleItems.length > 0 && (
            <ul className={styles.resultsList} aria-label="Kết quả tìm kiếm di tích">
              {visibleItems.map(renderResultCard)}
            </ul>
          )}

          {phase === "done" && filteredItems.length === 0 && (
            <div className={styles.emptyState}>
              <div className={styles.emptyIconCircle} aria-hidden="true">
                <Icon name="search" className="w-7 h-7" />
              </div>
              <h3 className={styles.emptyTitle}>Không tìm thấy di tích phù hợp</h3>
              <p className={styles.emptyBody}>
                {hasActiveFilter
                  ? "Không có di tích nào khớp với bộ lọc địa phương hoặc chủ đề đang chọn."
                  : "Không có mục lưu trữ nào khớp với từ khóa hiện tại. Hãy thử từ khóa ngắn hơn hoặc bỏ dấu để mở rộng kết quả."}
              </p>
              <button
                type="button"
                className={styles.emptyResetBtn}
                onClick={hasActiveFilter ? handleResetFilters : handleResetAll}
              >
                {hasActiveFilter ? "Đặt lại bộ lọc" : "Đặt lại tìm kiếm"}
              </button>
            </div>
          )}

          <div
            ref={feedbackRef}
            tabIndex={-1}
            role="status"
            className={
              phase === "error" || phase === "invalid"
                ? `${styles.feedback} ${styles.feedbackError}`
                : styles.feedback
            }
          >
            {phase === "idle" && (
              <p className={styles.feedbackMessage}>
                Nhập tên di tích hoặc địa phương để tra cứu nhanh trên toàn tỉnh.
              </p>
            )}
            {phase === "invalid" && <p className={styles.feedbackMessage}>{errorText}</p>}
            {phase === "loading" && <p className={styles.feedbackMessage}>Đang tìm di tích…</p>}
            {phase === "error" && (
              <>
                <p className={styles.feedbackMessage}>{errorText}</p>
                <button className={styles.actionBtn} type="button" onClick={handleRetry}>
                  Thử lại
                </button>
              </>
            )}
            {phase === "done" && hasMore && (
              <div className={styles.moreRow}>
                <button className={styles.actionBtn} type="button" onClick={handleShowMore}>
                  Xem thêm ({filteredItems.length - visibleItems.length} còn lại)
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
