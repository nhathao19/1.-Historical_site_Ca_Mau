"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  HeritageCollectionCommuneOption,
  HeritageCollectionItem,
  HeritageRank,
  HeritageTheme,
} from "../sites/heritage-collections";
import { safeMedia } from "./catalog";
import { parseCollectionsPayload } from "./heritage-collections-validation";
import { Photo } from "./photo";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import { Icon } from "./shell";
import styles from "./heritage-collections.module.css";

const DEFAULT_RANK_OPTIONS: readonly { value: HeritageRank; label: string }[] = [
  { value: "special", label: "Di tích quốc gia đặc biệt" },
  { value: "national", label: "Di tích quốc gia" },
  { value: "provincial", label: "Di tích cấp tỉnh" },
  { value: "unclassified", label: "Chưa phân loại" },
];

const DEFAULT_THEME_OPTIONS: readonly { value: HeritageTheme; label: string }[] = [
  { value: "history", label: "Lịch sử" },
  { value: "culture", label: "Văn hóa" },
  { value: "architecture", label: "Kiến trúc" },
  { value: "person", label: "Nhân vật" },
  { value: "unclassified", label: "Chưa phân loại" },
];

type Phase = "loading" | "done" | "error";

type FilterState = {
  commune: string;
  rank: string;
  theme: string;
};

const RANK_PRIORITY: Readonly<Record<HeritageRank, number>> = {
  special: 0,
  national: 1,
  provincial: 2,
  unclassified: 3,
};

function sourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Nguồn công khai";
  }
}

function pickHeroItem(items: readonly HeritageCollectionItem[]): HeritageCollectionItem | null {
  let best: HeritageCollectionItem | null = null;
  for (const item of items) {
    if (!safeMedia(item.coverImageUrl)) continue;
    if (!best) {
      best = item;
      continue;
    }
    const rankDiff = RANK_PRIORITY[item.rank] - RANK_PRIORITY[best.rank];
    if (rankDiff !== 0) {
      if (rankDiff < 0) best = item;
      continue;
    }
    const itemSourceScore = item.source ? 2 : item.themeSource ? 1 : 0;
    const bestSourceScore = best.source ? 2 : best.themeSource ? 1 : 0;
    if (itemSourceScore !== bestSourceScore) {
      if (itemSourceScore > bestSourceScore) best = item;
      continue;
    }
    const nameDiff = item.name.localeCompare(best.name, "vi");
    if (nameDiff < 0 || (nameDiff === 0 && item.slug.localeCompare(best.slug) < 0)) {
      best = item;
    }
  }
  return best;
}

function heroCaptionMeta(item: HeritageCollectionItem): string {
  if (item.rank !== "unclassified") return `${item.commune.name} · ${item.rankLabel}`;
  if (item.theme !== "unclassified") return `${item.commune.name} · ${item.themeLabel}`;
  return item.commune.name;
}

function themeBadgeClass(theme: HeritageTheme, stylesObj: typeof styles): string {
  switch (theme) {
    case "history":
      return stylesObj.themeHistory;
    case "culture":
      return stylesObj.themeCulture;
    case "architecture":
      return stylesObj.themeArchitecture;
    case "person":
      return stylesObj.themePerson;
    default:
      return stylesObj.themeLabelMuted;
  }
}

export function HeritageCollections() {
  const searchParams = useSearchParams();
  const initialFilters: FilterState = {
    commune: searchParams.get("commune") ?? "",
    rank: searchParams.get("rank") ?? "",
    theme: searchParams.get("theme") ?? "",
  };

  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorText, setErrorText] = useState("");
  const [items, setItems] = useState<HeritageCollectionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [communeOptions, setCommuneOptions] = useState<HeritageCollectionCommuneOption[]>([]);
  const [rankOptions, setRankOptions] =
    useState<readonly { value: HeritageRank; label: string }[]>(DEFAULT_RANK_OPTIONS);
  const [themeOptions, setThemeOptions] =
    useState<readonly { value: HeritageTheme; label: string }[]>(DEFAULT_THEME_OPTIONS);

  const controllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const loadCollections = useCallback((nextFilters: FilterState) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const seq = ++requestSeqRef.current;

    setErrorText("");
    setPhase("loading");

    const params = new URLSearchParams();
    if (nextFilters.commune) params.set("commune", nextFilters.commune);
    if (nextFilters.rank) params.set("rank", nextFilters.rank);
    if (nextFilters.theme) params.set("theme", nextFilters.theme);

    const qs = params.toString();
    const url = qs ? `/api/heritage-collections?${qs}` : "/api/heritage-collections";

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
            : "Không thể tải bộ sưu tập di tích. Vui lòng thử lại.";
        throw new Error(message);
      }
      return parseCollectionsPayload(data);
    })
      .then(payload => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        controllerRef.current = null;
        setItems(payload.items);
        setTotal(payload.total);
        setCommuneOptions(payload.options.communes);
        if (payload.options.ranks.length > 0) setRankOptions(payload.options.ranks);
        if (payload.options.themes.length > 0) setThemeOptions(payload.options.themes);
        setErrorText("");
        setPhase("done");
      })
      .catch(err => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        controllerRef.current = null;
        if (err instanceof RequestTimeoutError) {
          setErrorText("Quá thời gian tải bộ sưu tập di tích. Vui lòng thử lại.");
        } else if (err instanceof Error && err.message) {
          setErrorText(err.message);
        } else {
          setErrorText("Không thể tải bộ sưu tập di tích. Vui lòng kiểm tra kết nối.");
        }
        setPhase("error");
      });
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => loadCollections(initialFilters));
    return () => {
      cancelAnimationFrame(frame);
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
    // Initial fetch mirrors initial URL query parameters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function syncUrl(next: FilterState) {
    const url = new URL(window.location.href);
    if (next.commune) url.searchParams.set("commune", next.commune);
    else url.searchParams.delete("commune");
    if (next.rank) url.searchParams.set("rank", next.rank);
    else url.searchParams.delete("rank");
    if (next.theme) url.searchParams.set("theme", next.theme);
    else url.searchParams.delete("theme");
    window.history.replaceState(null, "", url);
  }

  function applyFilterChange(patch: Partial<FilterState>) {
    const next: FilterState = { ...filters, ...patch };
    setFilters(next);
    syncUrl(next);
    loadCollections(next);
  }

  function handleReset() {
    const cleared: FilterState = { commune: "", rank: "", theme: "" };
    setFilters(cleared);
    syncUrl(cleared);
    loadCollections(cleared);
    feedbackRef.current?.focus({ preventScroll: true });
  }

  function handleRetry() {
    loadCollections(filters);
    feedbackRef.current?.focus({ preventScroll: true });
  }

  const hasActiveFilters = Boolean(filters.commune || filters.rank || filters.theme);
  const heroItem = phase === "done" ? pickHeroItem(items) : null;
  const heroDetailHref = heroItem ? "/di-tich/" + encodeURIComponent(heroItem.slug) : null;
  const heroSourceUrl = heroItem ? (heroItem.source ?? heroItem.themeSource) : null;

  return (
    <>
      {/* Stitch Editorial Magazine Hero */}
      <section
        className={`intro collectionHero ${styles.heroSection}`}
        aria-label="Giới thiệu bộ sưu tập"
      >
        <div className={`collectionHeroCopy ${styles.heroCopy}`}>
          <div className={styles.heroBadgeRow}>
            <span className={styles.heroBadge}>Tư liệu số hóa</span>
            <span className={styles.heroSubLabel}>Bảo tàng số Cà Mau</span>
          </div>
          <h1 className={styles.heroTitle}>Bộ sưu tập Di sản &amp; Kiến trúc Văn hóa</h1>
          <p className={styles.heroLead}>
            Tuyển chọn các di tích lịch sử, văn hóa và kiến trúc đã xác minh theo địa phương, cấp xếp hạng và chủ đề phục vụ học tập truyền thống cho đoàn viên, thanh niên và học sinh.
          </p>
          <div className={styles.heroActions}>
            {heroDetailHref && (
              <Link className={styles.heroPrimaryBtn} href={heroDetailHref}>
                Đọc bài tiêu biểu
              </Link>
            )}
            <Link className={styles.heroSecondaryBtn} href="/">
              Xem trên bản đồ
            </Link>
          </div>
        </div>

        <div className={styles.heroVisual}>
          {heroItem && heroDetailHref ? (
            <figure className={styles.heroFigure} aria-label={`Di tích nổi bật ${heroItem.name}`}>
              <div className={styles.heroMedia}>
                <Photo
                  url={heroItem.coverImageUrl}
                  alt={`Ảnh bìa di tích ${heroItem.name} (${heroItem.commune.name})`}
                  eager
                />
              </div>
              <figcaption className={styles.heroCaption}>
                <div className={styles.heroCaptionMain}>
                  <Link className={styles.heroCaptionTitle} href={heroDetailHref}>
                    {heroItem.name}
                  </Link>
                  <span className={styles.heroCaptionMeta}>{heroCaptionMeta(heroItem)}</span>
                </div>
                {heroSourceUrl && (
                  <a
                    className={styles.heroCaptionSource}
                    href={heroSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Nguồn tư liệu: {sourceHost(heroSourceUrl)} ↗
                  </a>
                )}
              </figcaption>
            </figure>
          ) : (
            <div className={`heroPattern ${styles.heroPatternFrame}`} aria-hidden="true" />
          )}
        </div>
      </section>

      {/* Stitch Filter Bar & Card Grid */}
      <div className={styles.container}>
        <section className={styles.filterPanel} aria-label="Bộ lọc bộ sưu tập di tích">
          <div className={styles.filterGrid}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="collection-commune">
                Địa phương
              </label>
              <select
                id="collection-commune"
                className={styles.select}
                value={filters.commune}
                onChange={e => applyFilterChange({ commune: e.target.value })}
              >
                <option value="">Tất cả địa phương</option>
                {communeOptions.map(c => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="collection-rank">
                Cấp xếp hạng
              </label>
              <select
                id="collection-rank"
                className={styles.select}
                value={filters.rank}
                onChange={e => applyFilterChange({ rank: e.target.value })}
              >
                <option value="">Tất cả cấp xếp hạng</option>
                {rankOptions.map(r => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="collection-theme">
                Chủ đề
              </label>
              <select
                id="collection-theme"
                className={styles.select}
                value={filters.theme}
                onChange={e => applyFilterChange({ theme: e.target.value })}
              >
                <option value="">Tất cả chủ đề</option>
                {themeOptions.map(t => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.filterActions}>
              {phase === "done" && (
                <span className={styles.filterCount}>{total} kết quả</span>
              )}
              <button
                type="button"
                className={styles.resetBtn}
                onClick={handleReset}
                disabled={!hasActiveFilters}
              >
                Đặt lại bộ lọc
              </button>
            </div>
          </div>
        </section>

        <div ref={feedbackRef} tabIndex={-1} role="status" className={styles.statusRow}>
          {phase === "loading" && (
            <p className={styles.statusText}>Đang tải bộ sưu tập di tích…</p>
          )}
          {phase === "done" && (
            <p className={styles.statusText}>
              {total > 0
                ? `Hiển thị ${total} di tích đã xác minh trong bộ sưu tập.`
                : "Không tìm thấy di tích phù hợp với bộ lọc hiện tại."}
            </p>
          )}
          {phase === "error" && (
            <div className={styles.errorBox}>
              <p className={styles.errorText}>{errorText}</p>
              <button type="button" className={styles.actionBtn} onClick={handleRetry}>
                Thử lại
              </button>
            </div>
          )}
        </div>

        {phase === "done" && items.length === 0 && (
          <div className={styles.emptyBox}>
            <p className={styles.emptyText}>
              Hãy thử đổi địa phương, cấp xếp hạng hoặc chủ đề để xem thêm di tích.
            </p>
            {hasActiveFilters && (
              <button type="button" className={styles.actionBtn} onClick={handleReset}>
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}

        {phase === "done" && items.length > 0 && (
          <ul className={styles.grid} aria-label="Danh sách di tích trong bộ sưu tập">
            {items.map(item => {
              const detailHref = "/di-tich/" + encodeURIComponent(item.slug);
              const hasRankSource = Boolean(item.source);
              const hasThemeSource = Boolean(item.themeSource && item.themeSource !== item.source);
              return (
                <li key={item.slug} className={styles.card}>
                  <div className={styles.cardTop}>
                    <Link className={styles.coverLink} href={detailHref} aria-label={`Xem ${item.name}`}>
                      <div className={styles.cover}>
                        <Photo url={item.coverImageUrl} alt={item.name} />
                      </div>
                    </Link>

                    <div className={styles.body}>
                      <div className={styles.badges}>
                        <span
                          className={`${styles.themeBadge} ${themeBadgeClass(item.theme, styles)}`}
                        >
                          {item.themeLabel}
                        </span>
                        <span
                          className={
                            item.rank === "unclassified"
                              ? `${styles.badge} ${styles.badgeMuted}`
                              : `${styles.badge} ${styles.badgeRank}`
                          }
                        >
                          {item.rankLabel}
                        </span>
                      </div>

                      <h2 className={styles.title}>
                        <Link className={styles.titleLink} href={detailHref}>
                          {item.name}
                        </Link>
                      </h2>

                      <p className={styles.commune}>
                        <Icon name="pin" className={styles.communeIcon} />
                        <span>{item.commune.name}</span>
                      </p>

                      {item.introduction && <p className={styles.intro}>{item.introduction}</p>}
                      {item.rankNote && <p className={styles.rankNote}>{item.rankNote}</p>}
                    </div>
                  </div>

                  <footer className={styles.cardFooter}>
                    <div className={styles.sources}>
                      <span className={styles.sourceLabel}>Nguồn công khai:</span>{" "}
                      {hasRankSource && item.source ? (
                        <>
                          <a
                            className={styles.sourceLink}
                            href={item.source}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {sourceHost(item.source)} ↗
                          </a>
                          {hasThemeSource && item.themeSource && (
                            <>
                              {" · "}
                              <a
                                className={styles.sourceLink}
                                href={item.themeSource}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {sourceHost(item.themeSource)} ↗
                              </a>
                            </>
                          )}
                        </>
                      ) : item.themeSource ? (
                        <a
                          className={styles.sourceLink}
                          href={item.themeSource}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {sourceHost(item.themeSource)} ↗
                        </a>
                      ) : (
                        <span className={styles.unclassifiedText}>Chưa phân loại</span>
                      )}
                    </div>

                    <Link className={styles.detailLink} href={detailHref}>
                      <span>Xem bài</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </footer>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>
  );
}
