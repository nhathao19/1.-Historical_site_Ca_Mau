"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HeritageCollectionItem } from "../sites/heritage-collections";
import { parseCollectionsPayload } from "./heritage-collections-validation";
import {
  applyPresentationAction,
  buildPresentationDeck,
  clampJourneyIndex,
  CURATED_DECK_ID,
  formatSourceCitation,
  getPresentationKeyAction,
  HERITAGE_JOURNEYS,
  indexCollectionsBySlug,
  isFullscreenSupported,
  resolveJourneyStops,
  shouldHandlePresentationKey,
  validatePresentationParams,
} from "./heritage-journeys";
import { Photo } from "./photo";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import { Icon } from "./shell";
import styles from "./presentation-mode.module.css";

type Phase = "loading" | "done" | "error";

export function PresentationMode() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramResult = useMemo(() => validatePresentationParams(searchParams), [searchParams]);

  const [phase, setPhase] = useState<Phase>("loading");
  const [errorText, setErrorText] = useState("");
  const [items, setItems] = useState<HeritageCollectionItem[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(paramResult.deckId);
  const [invalidParamNotice, setInvalidParamNotice] = useState<boolean>(paramResult.invalid);
  const [slideIndex, setSlideIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState("");

  const controllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);

  // Keep local state synchronized when URL query parameter changes.
  useEffect(() => {
    setSelectedDeckId(paramResult.deckId);
    setInvalidParamNotice(paramResult.invalid);
    setSlideIndex(0);
    setFullscreenNotice("");
  }, [paramResult.deckId, paramResult.invalid]);

  const loadData = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const seq = ++requestSeqRef.current;

    setErrorText("");
    setPhase("loading");

    withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, async signal => {
      const res = await fetch("/api/heritage-collections", { signal, cache: "no-store" });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof (data as { error?: { message?: unknown } }).error?.message === "string"
            ? (data as { error: { message: string } }).error.message
            : "Không thể tải dữ liệu trình chiếu. Vui lòng thử lại.";
        throw new Error(message);
      }
      return parseCollectionsPayload(data);
    })
      .then(payload => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        controllerRef.current = null;
        setItems(payload.items);
        setErrorText("");
        setPhase("done");
      })
      .catch(err => {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        controllerRef.current = null;
        if (err instanceof RequestTimeoutError) {
          setErrorText("Quá thời gian tải dữ liệu trình chiếu. Vui lòng thử lại.");
        } else if (err instanceof Error && err.message) {
          setErrorText(err.message);
        } else {
          setErrorText("Không thể tải dữ liệu trình chiếu. Vui lòng kiểm tra kết nối.");
        }
        setPhase("error");
      });
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(() => loadData());
    return () => {
      cancelAnimationFrame(frame);
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [loadData]);

  const itemsBySlug = useMemo(() => indexCollectionsBySlug(items), [items]);
  const activeDeck = useMemo(
    () => (phase === "done" ? buildPresentationDeck(items, selectedDeckId) : null),
    [phase, items, selectedDeckId],
  );
  const totalSlides = activeDeck?.slides.length ?? 0;
  const safeIndex = clampJourneyIndex(slideIndex, totalSlides);
  const isPresenting = Boolean(activeDeck && totalSlides > 0);

  const exitFullscreenSafely = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit rejections.
    }
  }, []);

  const handleExitPresentation = useCallback(() => {
    void exitFullscreenSafely();
    setFullscreenNotice("");
    setSelectedDeckId(null);
    setSlideIndex(0);
    setInvalidParamNotice(false);
    router.replace("/trinh-chieu", { scroll: false });
  }, [exitFullscreenSafely, router]);

  const handleToggleFullscreen = useCallback(async () => {
    setFullscreenNotice("");
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      await exitFullscreenSafely();
      return;
    }
    const el = stageRef.current;
    if (!isFullscreenSupported(document, el) || !el) {
      setFullscreenNotice(
        "Trình duyệt không hỗ trợ chế độ toàn màn hình. Bạn vẫn có thể điều khiển trình chiếu bình thường.",
      );
      return;
    }
    try {
      await el.requestFullscreen();
    } catch {
      setFullscreenNotice(
        "Không thể bật chế độ toàn màn hình (đã bị từ chối hoặc không khả dụng). Bạn vẫn có thể dùng nút Trước/Sau và bàn phím bình thường.",
      );
    }
  }, [exitFullscreenSafely]);

  // Track browser fullscreen changes accurately.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current && Boolean(stageRef.current));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Keyboard shortcuts strictly scoped to active presentation mode.
  useEffect(() => {
    if (!isPresenting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (!shouldHandlePresentationKey(event.target)) return;
      const action = getPresentationKeyAction(event.key);
      if (!action) return;
      event.preventDefault();
      if (action.type === "exit") {
        handleExitPresentation();
        return;
      }
      setSlideIndex(prev => applyPresentationAction(action, prev, totalSlides));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPresenting, totalSlides, handleExitPresentation]);

  function handleSelectDeck(deckId: string) {
    setInvalidParamNotice(false);
    setFullscreenNotice("");
    setSlideIndex(0);
    setSelectedDeckId(deckId);
    router.replace(`/trinh-chieu?journey=${encodeURIComponent(deckId)}`, { scroll: false });
  }

  function handleBackToJourneys() {
    void exitFullscreenSafely();
    router.push("/hanh-trinh");
  }

  if (isPresenting && activeDeck) {
    const currentSlide = activeDeck.slides[safeIndex];
    const sourceHost = formatSourceCitation(currentSlide.source ?? currentSlide.themeSource);
    const detailHref = "/di-tich/" + encodeURIComponent(currentSlide.slug);
    const progressPercent = Math.round(((safeIndex + 1) / totalSlides) * 100);

    return (
      <div
        ref={stageRef}
        className={styles.stage}
        role="region"
        aria-roledescription="trình chiếu"
        aria-label={`Trình chiếu: ${activeDeck.title}`}
      >
        <div className={styles.stageTopBar}>
          <div className={styles.stageMeta}>
            <span className={styles.stageDeckBadge}>
              {activeDeck.isJourney ? "Hành trình học tập ảo" : "Bộ sưu tập công khai"}
            </span>
            <span className={styles.stageDeckTitle}>{activeDeck.title}</span>
          </div>

          <div className={styles.stageTopActions}>
            <span className={styles.slideCounter} aria-live="polite">
              Slide {safeIndex + 1} / {totalSlides}
            </span>
            <button
              type="button"
              className={styles.stageControlBtn}
              onClick={handleToggleFullscreen}
            >
              {isFullscreen ? "Thu nhỏ" : "Toàn màn hình"}
            </button>
            <button
              type="button"
              className={styles.stageExitBtn}
              onClick={handleExitPresentation}
            >
              Thoát (Esc)
            </button>
          </div>
        </div>

        {fullscreenNotice && (
          <div role="status" className={styles.fullscreenNotice}>
            {fullscreenNotice}
          </div>
        )}

        <div className={styles.slideCanvas}>
          <article className={styles.slideCard} aria-label={`Slide ${safeIndex + 1}: ${currentSlide.name}`}>
            <div className={styles.slideMedia}>
              <Photo
                url={currentSlide.coverImageUrl}
                alt={currentSlide.name}
                eager
              />
            </div>

            <div className={styles.slideContent}>
              <div className={styles.slideBadges}>
                <span className={styles.slideThemeBadge}>{currentSlide.themeLabel}</span>
                <span className={styles.slideRankBadge}>{currentSlide.rankLabel}</span>
              </div>

              <h1 className={styles.slideTitle}>{currentSlide.name}</h1>

              <p className={styles.slideCommune}>
                <Icon name="pin" className={styles.slidePinIcon} />
                <span>{currentSlide.commune.name}</span>
              </p>

              {currentSlide.introduction ? (
                <p className={styles.slideSummary}>{currentSlide.introduction}</p>
              ) : (
                <p className={styles.slideSummaryMuted}>
                  Chưa có đoạn tóm tắt ngắn cho di tích này trong dữ liệu công khai hiện tại.
                </p>
              )}

              <div className={styles.slideFooterInfo}>
                {currentSlide.rankNote && (
                  <p className={styles.slideNote}>{currentSlide.rankNote}</p>
                )}
                <p className={styles.slideSource}>
                  Nguồn công khai:{" "}
                  <span>{sourceHost ?? "Chưa gắn nguồn tham chiếu ngoài"}</span>
                </p>
                <div className={styles.slideInternalLinks}>
                  <Link className={styles.stageLinkBtn} href={detailHref}>
                    Đọc hồ sơ chi tiết
                  </Link>
                </div>
              </div>
            </div>
          </article>
        </div>

        <div className={styles.stageBottomBar}>
          <div className={styles.stageNavGroup}>
            <button
              type="button"
              className={styles.stageNavBtn}
              disabled={safeIndex <= 0}
              onClick={() => setSlideIndex(prev => clampJourneyIndex(prev - 1, totalSlides))}
            >
              ← Trước
            </button>
            <button
              type="button"
              className={styles.stageNavBtnPrimary}
              disabled={safeIndex >= totalSlides - 1}
              onClick={() => setSlideIndex(prev => clampJourneyIndex(prev + 1, totalSlides))}
            >
              Sau →
            </button>
          </div>

          <div className={styles.stageProgressWrap}>
            <div
              className={styles.stageProgressTrack}
              role="progressbar"
              aria-label="Tiến độ trình chiếu"
              aria-valuemin={1}
              aria-valuemax={totalSlides}
              aria-valuenow={safeIndex + 1}
            >
              <div
                className={styles.stageProgressFill}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className={styles.keyboardHint}>
              ← / → / Space: chuyển · Home / End · Esc: thoát
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.selectorPage}>
      <section className={styles.selectorHero} aria-label="Giới thiệu chế độ trình chiếu">
        <div className={styles.heroCopy}>
          <div className={styles.heroBadgeRow}>
            <span className={styles.heroBadge}>Trình chiếu 16:9</span>
            <span className={styles.heroSubLabel}>Ưu tiên máy chiếu &amp; màn hình lớn</span>
          </div>
          <h1 className={styles.heroTitle}>Chế độ trình chiếu di sản</h1>
          <p className={styles.heroLead}>
            Chọn một hành trình học tập hoặc toàn bộ bộ sưu tập công khai đã xác minh để trình chiếu lần lượt với nền tối tương phản cao, điều khiển bàn phím và hỗ trợ toàn màn hình.
          </p>
        </div>
        <div className={styles.heroActions}>
          <button
            type="button"
            className={styles.heroSecondaryBtn}
            onClick={handleBackToJourneys}
          >
            Quay về Hành trình
          </button>
        </div>
      </section>

      {invalidParamNotice && (
        <div role="status" className={styles.warningNotice}>
          Mã hành trình trên liên kết không hợp lệ hoặc không tồn tại. Vui lòng chọn một bộ trình chiếu hợp lệ bên dưới.
        </div>
      )}

      {phase === "loading" && (
        <div role="status" className={styles.statusBox}>
          <p className={styles.statusText}>Đang tải dữ liệu trình chiếu…</p>
        </div>
      )}

      {phase === "error" && (
        <div role="alert" className={styles.errorBox}>
          <p className={styles.errorText}>{errorText}</p>
          <button type="button" className={styles.primaryBtn} onClick={loadData}>
            Thử lại
          </button>
        </div>
      )}

      {phase === "done" && activeDeck && activeDeck.slides.length === 0 && (
        <div role="status" className={styles.warningNotice}>
          Bộ trình chiếu “{activeDeck.title}” hiện chưa có dữ liệu công khai khả dụng. Vui lòng chọn bộ khác bên dưới.
        </div>
      )}

      {phase === "done" && (
        <section className={styles.deckSection} aria-label="Chọn bộ trình chiếu">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Chọn nội dung trình chiếu</h2>
            <span className={styles.sectionCount}>
              {items.length} hồ sơ công khai sẵn sàng
            </span>
          </div>

          {items.length === 0 ? (
            <div className={styles.emptyBox}>
              <p className={styles.emptyTitle}>Chưa có hồ sơ di tích công khai nào để trình chiếu</p>
              <p className={styles.emptyText}>
                Vui lòng thử tải lại sau hoặc kiểm tra bộ sưu tập di tích.
              </p>
              <button type="button" className={styles.primaryBtn} onClick={loadData}>
                Tải lại
              </button>
            </div>
          ) : (
            <ul className={styles.deckGrid}>
              <li className={styles.deckCard}>
                <div className={styles.deckBody}>
                  <div className={styles.deckTopRow}>
                    <span className={styles.curatedBadge}>Tuyển chọn chung</span>
                    <span className={styles.deckCount}>{items.length} slide</span>
                  </div>
                  <h3 className={styles.deckTitle}>Toàn bộ bộ sưu tập công khai</h3>
                  <p className={styles.deckSummary}>
                    Trình chiếu đầy đủ các di tích lịch sử, văn hóa và kiến trúc đã được xác minh trong hệ thống.
                  </p>
                </div>
                <footer className={styles.deckFooter}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => handleSelectDeck(CURATED_DECK_ID)}
                  >
                    Bắt đầu trình chiếu
                  </button>
                </footer>
              </li>

              {HERITAGE_JOURNEYS.map(journey => {
                const resolved = resolveJourneyStops(journey, itemsBySlug);
                const count = resolved.stops.length;
                return (
                  <li key={journey.id} className={styles.deckCard}>
                    <div className={styles.deckBody}>
                      <div className={styles.deckTopRow}>
                        <span className={styles.themeBadge}>{journey.themeLabel}</span>
                        <span className={styles.deckCount}>
                          {count > 0 ? `${count} slide` : "Chưa có dữ liệu"}
                        </span>
                      </div>
                      <h3 className={styles.deckTitle}>{journey.title}</h3>
                      <p className={styles.deckSummary}>{journey.summary}</p>
                      {resolved.missingSlugs.length > 0 && count > 0 && (
                        <p className={styles.missingNote}>
                          ({resolved.missingSlugs.length} mục chưa sẵn sàng trong dữ liệu công khai.)
                        </p>
                      )}
                    </div>
                    <footer className={styles.deckFooter}>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        disabled={count <= 0}
                        onClick={() => handleSelectDeck(journey.id)}
                      >
                        {count > 0 ? "Bắt đầu trình chiếu" : "Chưa sẵn sàng"}
                      </button>
                    </footer>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
