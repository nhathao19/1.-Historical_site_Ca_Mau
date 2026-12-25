"use client";

import { useEffect, useRef, useState } from "react";
import { fold } from "./catalog";
import { EXPLORER_TIMEOUT_MS, withRequestDeadline } from "./request-deadline";
import { parseSearchPayload, type SearchItem } from "./site-search-validation";

export const SUGGESTION_DEBOUNCE_MS = 250;
export const MAX_SITE_SUGGESTIONS = 6;
export const INVALID_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function validateSearchQuery(raw: string): string | null {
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
  const folded = fold(trimmed);
  if ([...folded].length < 2) {
    return "Từ khóa tìm kiếm cần từ 2 đến 100 ký tự.";
  }
  return null;
}

export function isValidSuggestionQuery(raw: string): boolean {
  return validateSearchQuery(raw) === null;
}

export function safeSiteHref(slug: string): string {
  return "/di-tich/" + encodeURIComponent(slug);
}

export type SuggestionState = {
  items: SearchItem[];
  loading: boolean;
  error: string;
  queryKey: string;
};

const EMPTY_STATE: SuggestionState = {
  items: [],
  loading: false,
  error: "",
  queryKey: "",
};

export function useSiteSuggestions({
  query,
  enabled = true,
  isComposing = false,
  debounceMs = SUGGESTION_DEBOUNCE_MS,
}: {
  query: string;
  enabled?: boolean;
  isComposing?: boolean;
  debounceMs?: number;
}): SuggestionState {
  const [state, setState] = useState<SuggestionState>(EMPTY_STATE);
  const controllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const trimmed = query.trim();
    const canSearch = enabled && !isComposing && isValidSuggestionQuery(query);

    if (!canSearch) {
      controllerRef.current?.abort();
      controllerRef.current = null;
      seqRef.current += 1;
      setState(prev =>
        prev.items.length === 0 && !prev.loading && !prev.error && !prev.queryKey ? prev : EMPTY_STATE,
      );
      return;
    }

    const normalizedKey = fold(trimmed);
    const seq = ++seqRef.current;

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      setState({
        items: [],
        loading: true,
        error: "",
        queryKey: normalizedKey,
      });

      const params = new URLSearchParams({ q: trimmed });
      const url = "/api/site-search?" + params.toString();

      withRequestDeadline(controller.signal, EXPLORER_TIMEOUT_MS, async signal => {
        const res = await fetch(url, { signal, cache: "no-store" });
        const data: unknown = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error("suggestion_fetch_failed");
        }
        return parseSearchPayload(data);
      })
        .then(payload => {
          if (controller.signal.aborted || seq !== seqRef.current) return;
          controllerRef.current = null;
          setState({
            items: payload.items.slice(0, MAX_SITE_SUGGESTIONS),
            loading: false,
            error: "",
            queryKey: normalizedKey,
          });
        })
        .catch(() => {
          if (controller.signal.aborted || seq !== seqRef.current) return;
          controllerRef.current = null;
          setState({
            items: [],
            loading: false,
            error: "Chưa tải được gợi ý trực tiếp. Bạn vẫn có thể nhấn Enter để tìm kiếm.",
            queryKey: normalizedKey,
          });
        });
    }, debounceMs);

    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [query, enabled, isComposing, debounceMs]);

  return state;
}
