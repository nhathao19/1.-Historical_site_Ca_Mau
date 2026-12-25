"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./shell";
import { EXPLORER_TIMEOUT_MS, RequestTimeoutError, withRequestDeadline } from "./request-deadline";
import { parseSearchPayload, type SearchPayload } from "./site-search-validation";
import styles from "./site-search.module.css";

const PAGE_SIZE = 20;
const INVALID_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

type SearchPhase = "idle" | "invalid" | "loading" | "done" | "error";

function validateClientQuery(raw: string): string | null {
  if (INVALID_CONTROL_CHARS.test(raw)) {
    return "Từ khóa tìm kiếm chứa ký tự không hợp lệ.";
  }
  const trimmed = raw.trim();
  const len = [...trimmed].length;
  if (len === 0) {
    return "Vui lòng nhập từ khóa tìm kiếm (2–100 ký tự).";
  }
  if (len < 2 || len > 100) {
    return "Từ khóa tìm kiếm cần từ 2 đến 100 ký tự.";
  }
  return null;
}

export function SiteSearch() {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get("q") ?? "";

  const [input, setInput] = useState(initialParam);
  const [submittedQuery, setSubmittedQuery] = useState(initialParam.trim());
  const [phase, setPhase] = useState<SearchPhase>("idle");
  const [errorText, setErrorText] = useState("");
  const [result, setResult] = useState<SearchPayload>({ items: [], total: 0 });
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const controllerRef = useRef<AbortController | null>(null);
  const inFlightQueryRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const feedbackRef = useRef<HTMLDivElement>(null);

  const runSearch = useCallback((rawQuery: string, force = false) => {
    const validationError = validateClientQuery(rawQuery);
    if (validationError) {
      controllerRef.current?.abort();
      controllerRef.current = null;
      inFlightQueryRef.current = null;
      requestSeqRef.current += 1;
      setSubmittedQuery(rawQuery.trim());
      setResult({ items: [], total: 0 });
      setVisibleCount(PAGE_SIZE);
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

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateUrl(input);
    runSearch(input);
  }

  function handleRetry() {
    runSearch(submittedQuery || input, true);
    feedbackRef.current?.focus({ preventScroll: true });
  }

  function handleShowMore() {
    setVisibleCount(count => count + PAGE_SIZE);
    feedbackRef.current?.focus({ preventScroll: true });
  }

  const visibleItems = result.items.slice(0, visibleCount);
  const hasMore = visibleCount < result.items.length;

  return (
    <div className={styles.container}>
      <Link className={styles.backLink} href="/">
        <Icon name="back" /> Về bản đồ di tích
      </Link>

      <form className={styles.form} onSubmit={handleSubmit} role="search" aria-label="Tìm kiếm di tích toàn tỉnh">
        <label className={styles.label} htmlFor="site-search-input">
          Tên di tích hoặc xã, phường
        </label>
        <div className={styles.controls}>
          <input
            id="site-search-input"
            className={styles.input}
            type="search"
            name="q"
            value={input}
            maxLength={100}
            onChange={e => setInput(e.target.value)}
            placeholder="Ví dụ: Đất Mũi, U Minh, Năm Căn…"
            autoComplete="off"
          />
          <button className={styles.submitBtn} type="submit">
            <Icon name="search" /> Tìm di tích
          </button>
        </div>
        <p className={styles.hint}>
          Hỗ trợ gõ có dấu hoặc không dấu, chữ hoa/thường và nhiều khoảng trắng (2–100 ký tự).
        </p>
      </form>

      {phase === "done" && (
        <p className={styles.statusBar} role="status">
          {result.total > 0
            ? `${result.total} di tích phù hợp với “${submittedQuery}” (đang hiển thị ${visibleItems.length}/${result.total})`
            : `Không tìm thấy di tích phù hợp với “${submittedQuery}”.`}
        </p>
      )}

      {visibleItems.length > 0 && phase === "done" && (
        <ul className={styles.results} aria-label="Kết quả tìm kiếm di tích">
          {visibleItems.map(item => (
            <li className={styles.resultItem} key={item.slug}>
              <Link className={styles.resultLink} href={"/di-tich/" + encodeURIComponent(item.slug)}>
                <span className={styles.resultThumb} aria-hidden="true">
                  <Icon name="temple" />
                </span>
                <span className={styles.resultBody}>
                  <span className={styles.resultTitle}>{item.name}</span>
                  <span className={styles.resultCommune}>
                    <Icon name="pin" /> {item.commune.name}
                  </span>
                </span>
                <span className={styles.resultArrow} aria-hidden="true">
                  <Icon name="next" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
        {phase === "done" && result.total === 0 && (
          <p className={styles.feedbackMessage}>
            Hãy thử từ khóa ngắn hơn hoặc bỏ dấu để mở rộng kết quả.
          </p>
        )}
        {phase === "done" && hasMore && (
          <div className={styles.moreRow}>
            <button className={styles.actionBtn} type="button" onClick={handleShowMore}>
              Xem thêm ({result.items.length - visibleItems.length} còn lại)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
