"use client";

import { useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "camau-theme";
const THEME_EVENT_NAME = "camau-theme-change";

function parseTheme(value: unknown): ThemeMode {
  return value === "dark" ? "dark" : "light";
}

function readDocumentTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  const attr = document.documentElement.dataset.theme;
  if (attr === "dark" || attr === "light") return attr;
  try {
    return parseTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "light";
  }
}

function applyTheme(next: ThemeMode) {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = next;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore blocked storage (private browsing / restricted iframes).
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT_NAME, { detail: next }));
  }
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    const next = parseTheme(event.newValue);
    document.documentElement.dataset.theme = next;
    onChange();
  };

  const handleLocalChange = () => {
    onChange();
  };

  const observer = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === "attributes" && mutation.attributeName === "data-theme") {
        onChange();
        break;
      }
    }
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_EVENT_NAME, handleLocalChange);

  return () => {
    observer.disconnect();
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_EVENT_NAME, handleLocalChange);
  };
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<ThemeMode>(subscribeTheme, readDocumentTheme, () => "light");
  const isDark = theme === "dark";

  function handleToggle() {
    applyTheme(isDark ? "light" : "dark");
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={isDark}
      aria-label={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      title={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      data-theme-toggle="true"
      className={`inline-flex items-center justify-center gap-gutter-xs min-w-[40px] min-h-[40px] px-2.5 lg:px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest text-primary hover:border-secondary hover:bg-primary-container transition-colors duration-state-change focus-visible:outline-2 focus-visible:outline-secondary focus-visible:outline-offset-2 font-label text-label-md shrink-0 cursor-pointer ${className}`.trim()}
    >
      {isDark ? (
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-tertiary shrink-0"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-secondary shrink-0"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
        </svg>
      )}
      <span className="hidden lg:inline">{isDark ? "Sáng" : "Tối"}</span>
    </button>
  );
}
