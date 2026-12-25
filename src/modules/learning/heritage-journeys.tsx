"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HeritageCollectionItem } from "../sites/heritage-collections";
import { parseCollectionsPayload } from "./heritage-collections-validation";
import {
  clampJourneyIndex,
  computeJourneyProgress,
  formatSourceCitation,
  HERITAGE_JOURNEYS,
  indexCollectionsBySlug,
  loadJourneyProgressMap,
  resolveJourneyStops,
  saveJourneyProgressMap,
  type JourneyProgressEntry,
} from "./heritage-journeys";
import { Photo } from "./photo";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import { Icon } from "./shell";
import styles from "./heritage-journeys.module.css";

type Phase = "loading" | "done" | "error";

export function HeritageJourneys() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorText, setErrorText] = useState("");
  const [items, setItems] = useState<HeritageCollectionItem[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, JourneyProgressEntry>>({});
  const [storageBlocked, setStorageBlocked] = useState(false);
  const [activeJourneyId, setActiveJourneyId] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const runnerRef = useRef<HTMLElement>(null);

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
            : "Không thể tải dữ liệu hành trình. Vui lòng thử lại.";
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
          setErrorText("Quá thời gian tải dữ liệu hành trình. Vui lòng thử lại.");
        } else if (err instanceof Error && err.message) {
          setErrorText(err.message);
        } else {
          setErrorText("Không thể tải dữ liệu hành trình. Vui lòng kiểm tra kết nối.");
        }
        setPhase("error");
      });
  }, []);

  useEffect(() => {
    const restored = loadJourneyProgressMap();
    const frame = requestAnimationFrame(() => {
      setProgressMap(restored.entries);
      setStorageBlocked(restored.storageBlocked);
      loadData();
    });
    return () => {
      cancelAnimationFrame(frame);
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [loadData]);

  const itemsBySlug = useMemo(() => indexCollectionsBySlug(items), [items]);
  const resolvedJourneys = useMemo(
    () => HERITAGE_JOURNEYS.map(journey => resolveJourneyStops(journey, itemsBySlug)),
    [itemsBySlug],
  );

  const activeResolved = useMemo(
    () => resolvedJourneys.find(entry => entry.journey.id === activeJourneyId) ?? null,
    [resolvedJourneys, activeJourneyId],
  );

  function persistNextMap(next: Record<string, JourneyProgressEntry>) {
    setProgressMap(next);
    const saved = saveJourneyProgressMap(next);
    if (!saved) setStorageBlocked(true);
  }

  function handleStartOrResume(journeyId: string, stopCount: number) {
    if (stopCount <= 0) return;
    const existing = progressMap[journeyId];
    if (!existing) {
      const next: Record<string, JourneyProgressEntry> = {
        ...progressMap,
        [journeyId]: { currentIndex: 0, completed: false, visitedCount: 1 },
      };
      persistNextMap(next);
    } else {
      const safeIndex = clampJourneyIndex(existing.currentIndex, stopCount);
      if (safeIndex !== existing.currentIndex) {
        persistNextMap({
          ...progressMap,
          [journeyId]: {
            ...existing,
            currentIndex: safeIndex,
            visitedCount: Math.min(stopCount, Math.max(existing.visitedCount, safeIndex + 1)),
          },
        });
      }
    }
    setActiveJourneyId(journeyId);
    requestAnimationFrame(() => runnerRef.current?.focus({ preventScroll: false }));
  }

  function handleRestart(journeyId: string, stopCount: number, openAfter = true) {
    if (stopCount <= 0) return;
    const next: Record<string, JourneyProgressEntry> = {
      ...progressMap,
      [journeyId]: { currentIndex: 0, completed: false, visitedCount: 1 },
    };
    persistNextMap(next);
    if (openAfter) {
      setActiveJourneyId(journeyId);
      requestAnimationFrame(() => runnerRef.current?.focus({ preventScroll: false }));
    }
  }

  function handleSelectStop(journeyId: string, targetIndex: number, stopCount: number) {
    if (stopCount <= 0) return;
    const safeIndex = clampJourneyIndex(targetIndex, stopCount);
    const existing = progressMap[journeyId];
    const visitedCount = Math.min(
      stopCount,
      Math.max(existing?.visitedCount ?? 1, safeIndex + 1),
    );
    const next: Record<string, JourneyProgressEntry> = {
      ...progressMap,
      [journeyId]: {
        currentIndex: safeIndex,
        completed: existing?.completed ?? false,
        visitedCount,
      },
    };
    persistNextMap(next);
  }

  function handleNext(journeyId: string, currentIndex: number, stopCount: number) {
    if (stopCount <= 0) return;
    if (currentIndex >= stopCount - 1) {
      persistNextMap({
        ...progressMap,
        [journeyId]: {
          currentIndex: stopCount - 1,
          completed: true,
          visitedCount: stopCount,
        },
      });
      return;
    }
    handleSelectStop(journeyId, currentIndex + 1, stopCount);
  }

  function handlePrev(journeyId: string, currentIndex: number, stopCount: number) {
    if (stopCount <= 0 || currentIndex <= 0) return;
    handleSelectStop(journeyId, currentIndex - 1, stopCount);
  }

  const totalAvailableJourneys = resolvedJourneys.filter(entry => entry.stops.length > 0).length;

  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-label="Giới thiệu hành trình khám phá di sản">
        <div className={styles.heroContent}>
          <div className={styles.heroBadgeRow}>
            <span className={styles.heroBadge}>Hành trình học tập ảo</span>
            <span className={styles.heroSubLabel}>Tư liệu công khai đã xác minh</span>
          </div>
          <h1 className={styles.heroTitle}>Hành trình khám phá di sản</h1>
          <p className={styles.heroLead}>
            Tìm hiểu các di tích lịch sử, văn hóa và kiến trúc Cà Mau theo từng chủ đề học tập. Tiến độ được lưu ngay trên trình duyệt của bạn, không cần tài khoản.
          </p>
          <p className={styles.virtualNotice}>
            <strong>Lưu ý:</strong> Đây là hành trình học tập ảo phục vụ giáo dục truyền thống — không phải lộ trình di chuyển thực tế và không cung cấp chỉ đường hay tọa độ đơn vị.
          </p>
        </div>
        <div className={styles.heroActions}>
          <Link className={styles.heroSecondaryBtn} href="/trinh-chieu">
            Mở chế độ trình chiếu
          </Link>
          <Link className={styles.heroGhostBtn} href="/bo-suu-tap">
            Xem bộ sưu tập
          </Link>
        </div>
      </section>

      {storageBlocked && (
        <div role="status" className={styles.storageNotice}>
          Trình duyệt đang chặn lưu trữ cục bộ (localStorage). Bạn vẫn có thể học bình thường trong phiên hiện tại nhưng tiến độ sẽ không được giữ lại sau khi tải lại trang.
        </div>
      )}

      {phase === "loading" && (
        <div role="status" className={styles.statusBox}>
          <p className={styles.statusText}>Đang tải danh sách hành trình di sản…</p>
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

      {phase === "done" && totalAvailableJourneys === 0 && (
        <div role="status" className={styles.emptyBox}>
          <p className={styles.emptyTitle}>Chưa có dữ liệu hành trình khả dụng</p>
          <p className={styles.emptyText}>
            Hiện chưa có hồ sơ công khai nào trong bộ sưu tập khớp với các hành trình học tập. Vui lòng thử lại sau hoặc quay về bộ sưu tập.
          </p>
          <div className={styles.emptyActions}>
            <button type="button" className={styles.primaryBtn} onClick={loadData}>
              Tải lại
            </button>
            <Link className={styles.secondaryBtn} href="/bo-suu-tap">
              Xem bộ sưu tập
            </Link>
          </div>
        </div>
      )}

      {phase === "done" && activeResolved && activeResolved.stops.length > 0 && (() => {
        const stopCount = activeResolved.stops.length;
        const progress = computeJourneyProgress(
          progressMap[activeResolved.journey.id],
          stopCount,
        );
        const currentStop = activeResolved.stops[progress.currentIndex];
        const detailHref = "/di-tich/" + encodeURIComponent(currentStop.slug);
        const presentationHref = `/trinh-chieu?journey=${encodeURIComponent(activeResolved.journey.id)}`;
        const sourceHost = formatSourceCitation(currentStop.source ?? currentStop.themeSource);

        return (
          <section
            ref={runnerRef}
            tabIndex={-1}
            className={styles.runner}
            aria-label={`Đang học hành trình ${activeResolved.journey.title}`}
          >
            <div className={styles.runnerHeader}>
              <div className={styles.runnerHeading}>
                <button
                  type="button"
                  className={styles.backBtn}
                  onClick={() => setActiveJourneyId(null)}
                >
                  <Icon name="back" className="w-4 h-4 shrink-0" />
                  <span>Tất cả hành trình</span>
                </button>
                <span className={styles.themeBadge}>{activeResolved.journey.themeLabel}</span>
                <h2 className={styles.runnerTitle}>{activeResolved.journey.title}</h2>
                <p className={styles.runnerMeta}>
                  Hành trình học tập ảo · Tiến độ{" "}
                  <strong>
                    {progress.displayStep}/{stopCount}
                  </strong>
                  {progress.completed ? " · Đã hoàn thành" : ""}
                </p>
              </div>
              <div className={styles.runnerHeaderActions}>
                <Link className={styles.secondaryBtn} href={presentationHref}>
                  Trình chiếu hành trình
                </Link>
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={() => handleRestart(activeResolved.journey.id, stopCount, true)}
                >
                  Bắt đầu lại
                </button>
              </div>
            </div>

            <div
              className={styles.progressTrack}
              role="progressbar"
              aria-label="Tiến độ hành trình"
              aria-valuemin={0}
              aria-valuemax={stopCount}
              aria-valuenow={progress.displayStep}
            >
              <div className={styles.progressFill} style={{ width: `${progress.percent}%` }} />
            </div>

            {activeResolved.missingSlugs.length > 0 && (
              <p className={styles.missingNotice}>
                Lưu ý: Có {activeResolved.missingSlugs.length} mục trong danh sách chưa sẵn sàng ở dữ liệu công khai hiện tại nên không được hiển thị.
              </p>
            )}

            {progress.completed && (
              <div role="status" className={styles.completeBanner}>
                <div>
                  <strong className={styles.completeTitle}>
                    Bạn đã hoàn thành hành trình “{activeResolved.journey.title}”!
                  </strong>
                  <p className={styles.completeText}>
                    Đã xem đủ {stopCount}/{stopCount} điểm học tập công khai. Bạn có thể xem lại từng điểm, trình chiếu hoặc bắt đầu lại bất kỳ lúc nào.
                  </p>
                </div>
                <div className={styles.completeActions}>
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    onClick={() => handleRestart(activeResolved.journey.id, stopCount, true)}
                  >
                    Bắt đầu lại
                  </button>
                  <Link className={styles.secondaryBtn} href={presentationHref}>
                    Trình chiếu
                  </Link>
                </div>
              </div>
            )}

            <div className={styles.runnerGrid}>
              <article className={styles.stopCard} aria-label={`Điểm ${progress.currentIndex + 1}: ${currentStop.name}`}>
                <div className={styles.stopMedia}>
                  <Photo
                    url={currentStop.coverImageUrl}
                    alt={currentStop.name}
                    eager
                  />
                </div>
                <div className={styles.stopBody}>
                  <div className={styles.stopBadges}>
                    <span className={styles.stepPill}>
                      Điểm {progress.currentIndex + 1}/{stopCount}
                    </span>
                    <span className={styles.rankBadge}>{currentStop.rankLabel}</span>
                    <span className={styles.themePill}>{currentStop.themeLabel}</span>
                  </div>

                  <h3 className={styles.stopTitle}>{currentStop.name}</h3>

                  <p className={styles.stopCommune}>
                    <Icon name="pin" className={styles.communeIcon} />
                    <span>{currentStop.commune.name}</span>
                  </p>

                  {currentStop.introduction ? (
                    <p className={styles.stopIntro}>{currentStop.introduction}</p>
                  ) : (
                    <p className={styles.stopIntroMuted}>
                      Chưa có đoạn tóm tắt ngắn. Vui lòng mở hồ sơ chi tiết để xem tư liệu công khai.
                    </p>
                  )}

                  {currentStop.rankNote && (
                    <p className={styles.stopRankNote}>{currentStop.rankNote}</p>
                  )}

                  {sourceHost && (
                    <p className={styles.stopSource}>
                      Nguồn tư liệu công khai: <span>{sourceHost}</span>
                    </p>
                  )}

                  <div className={styles.stopActions}>
                    <Link className={styles.primaryBtn} href={detailHref}>
                      Đọc chi tiết
                    </Link>
                    <div className={styles.stepNav}>
                      <button
                        type="button"
                        className={styles.secondaryBtn}
                        disabled={progress.currentIndex <= 0}
                        onClick={() =>
                          handlePrev(activeResolved.journey.id, progress.currentIndex, stopCount)
                        }
                      >
                        Quay lại
                      </button>
                      <button
                        type="button"
                        className={styles.primaryBtn}
                        onClick={() =>
                          handleNext(activeResolved.journey.id, progress.currentIndex, stopCount)
                        }
                      >
                        {progress.currentIndex >= stopCount - 1
                          ? progress.completed
                            ? "Đã hoàn thành"
                            : "Hoàn thành"
                          : "Tiếp theo"}
                      </button>
                    </div>
                  </div>
                </div>
              </article>

              <aside className={styles.stopListPanel} aria-label="Danh sách điểm theo thứ tự">
                <h3 className={styles.stopListHeading}>Danh sách điểm ({stopCount})</h3>
                <ol className={styles.stopList}>
                  {activeResolved.stops.map((stop, idx) => {
                    const isCurrent = idx === progress.currentIndex;
                    const isVisited = progress.completed || idx < progress.displayStep;
                    return (
                      <li key={stop.slug}>
                        <button
                          type="button"
                          aria-current={isCurrent ? "step" : undefined}
                          className={`${styles.stopListItem} ${
                            isCurrent
                              ? styles.stopListItemCurrent
                              : isVisited
                                ? styles.stopListItemVisited
                                : ""
                          }`}
                          onClick={() =>
                            handleSelectStop(activeResolved.journey.id, idx, stopCount)
                          }
                        >
                          <span className={styles.stopIndex}>{idx + 1}</span>
                          <span className={styles.stopItemText}>
                            <span className={styles.stopItemName}>{stop.name}</span>
                            <span className={styles.stopItemMeta}>{stop.commune.name}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </aside>
            </div>
          </section>
        );
      })()}

      {phase === "done" && (
        <section className={styles.gridSection} aria-label="Danh sách hành trình theo chủ đề">
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Chọn hành trình học tập</h2>
            <span className={styles.sectionCount}>{HERITAGE_JOURNEYS.length} hành trình</span>
          </div>

          <ul className={styles.journeyGrid}>
            {resolvedJourneys.map(({ journey, stops, missingSlugs }) => {
              const stopCount = stops.length;
              const progress = computeJourneyProgress(progressMap[journey.id], stopCount);
              const presentationHref = `/trinh-chieu?journey=${encodeURIComponent(journey.id)}`;
              const isAvailable = stopCount > 0;
              const isActive = activeJourneyId === journey.id;

              return (
                <li
                  key={journey.id}
                  className={`${styles.journeyCard} ${isActive ? styles.journeyCardActive : ""}`}
                >
                  <div className={styles.cardBody}>
                    <div className={styles.cardTopRow}>
                      <span className={styles.themeBadge}>{journey.themeLabel}</span>
                      <span className={styles.countBadge}>
                        {isAvailable ? `${stopCount} điểm` : "Chưa có dữ liệu"}
                      </span>
                    </div>

                    <h3 className={styles.cardTitle}>{journey.title}</h3>
                    <p className={styles.cardSummary}>{journey.summary}</p>

                    {isAvailable ? (
                      <div className={styles.cardProgress}>
                        <div className={styles.cardProgressMeta}>
                          <span>
                            {progress.completed
                              ? "Đã hoàn thành"
                              : progress.started
                                ? "Đang học"
                                : "Chưa bắt đầu"}
                          </span>
                          <strong>
                            {progress.displayStep}/{stopCount}
                          </strong>
                        </div>
                        <div className={styles.progressTrackSmall} aria-hidden="true">
                          <div
                            className={styles.progressFill}
                            style={{ width: `${progress.percent}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <p className={styles.missingNotice}>
                        Các mục trong hành trình này chưa sẵn sàng ở dữ liệu công khai hiện tại.
                      </p>
                    )}

                    {isAvailable && (
                      <ol className={styles.previewList} aria-label={`Các điểm trong ${journey.title}`}>
                        {stops.map((stop, idx) => (
                          <li key={stop.slug} className={styles.previewItem}>
                            <span className={styles.previewIndex}>{idx + 1}.</span>
                            <span className={styles.previewName}>{stop.name}</span>
                          </li>
                        ))}
                      </ol>
                    )}

                    {isAvailable && missingSlugs.length > 0 && (
                      <p className={styles.missingSmall}>
                        ({missingSlugs.length} mục chưa sẵn sàng trong dữ liệu công khai.)
                      </p>
                    )}
                  </div>

                  <footer className={styles.cardFooter}>
                    <button
                      type="button"
                      className={styles.primaryBtn}
                      disabled={!isAvailable}
                      onClick={() => handleStartOrResume(journey.id, stopCount)}
                    >
                      {!isAvailable
                        ? "Chưa sẵn sàng"
                        : progress.completed
                          ? "Xem lại"
                          : progress.started
                            ? "Tiếp tục"
                            : "Bắt đầu"}
                    </button>

                    {isAvailable && (
                      <Link className={styles.secondaryBtn} href={presentationHref}>
                        Trình chiếu
                      </Link>
                    )}

                    {isAvailable && progress.started && (
                      <button
                        type="button"
                        className={styles.ghostBtn}
                        onClick={() => handleRestart(journey.id, stopCount, false)}
                      >
                        Bắt đầu lại
                      </button>
                    )}
                  </footer>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
