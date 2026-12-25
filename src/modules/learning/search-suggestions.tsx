"use client";

import type { SearchItem } from "./site-search-validation";
import type { Commune } from "./catalog";
import { Icon } from "./shell";
import styles from "./search-suggestions.module.css";

export type SuggestionOption =
  | { kind: "commune"; id: string; commune: Commune }
  | { kind: "site"; id: string; site: SearchItem };

export function buildSuggestionOptions({
  listboxId,
  communes = [],
  sites = [],
}: {
  listboxId: string;
  communes?: Commune[];
  sites?: SearchItem[];
}): SuggestionOption[] {
  const options: SuggestionOption[] = [];
  for (const commune of communes) {
    options.push({
      kind: "commune",
      id: `${listboxId}-commune-${commune.slug}`,
      commune,
    });
  }
  for (const site of sites) {
    options.push({
      kind: "site",
      id: `${listboxId}-site-${site.slug}`,
      site,
    });
  }
  return options;
}

export function SearchSuggestions({
  listboxId,
  open,
  label,
  options,
  activeIndex,
  loading,
  error,
  showEmpty,
  emptyMessage = "Không có gợi ý phù hợp. Nhấn Enter để tìm toàn tỉnh.",
  dropdownClassName,
  onSelect,
  onHover,
}: {
  listboxId: string;
  open: boolean;
  label: string;
  options: SuggestionOption[];
  activeIndex: number;
  loading: boolean;
  error: string;
  showEmpty: boolean;
  emptyMessage?: string;
  dropdownClassName?: string;
  onSelect: (option: SuggestionOption) => void;
  onHover: (index: number) => void;
}) {
  if (!open) return null;

  const communeOptions = options
    .map((option, index) => ({ option, index }))
    .filter((entry): entry is { option: Extract<SuggestionOption, { kind: "commune" }>; index: number } =>
      entry.option.kind === "commune",
    );
  const siteOptions = options
    .map((option, index) => ({ option, index }))
    .filter((entry): entry is { option: Extract<SuggestionOption, { kind: "site" }>; index: number } =>
      entry.option.kind === "site",
    );

  const hasContent = options.length > 0 || loading || Boolean(error) || showEmpty;
  if (!hasContent) return null;

  return (
    <div
      className={dropdownClassName ? `${styles.dropdown} ${dropdownClassName}` : styles.dropdown}
      data-suggestions-dropdown="true"
    >
      <ul
        id={listboxId}
        role="listbox"
        aria-label={label}
        className={styles.list}
      >
        {communeOptions.length > 0 && (
          <li role="presentation" className={styles.groupLabel}>
            Địa bàn xã, phường
          </li>
        )}
        {communeOptions.map(({ option, index }) => {
          const isActive = index === activeIndex;
          return (
            <li
              key={option.id}
              id={option.id}
              role="option"
              aria-selected={isActive}
              className={`${styles.option} ${isActive ? styles.optionActive : ""}`}
              onMouseDown={e => e.preventDefault()}
              onMouseEnter={() => onHover(index)}
              onClick={() => onSelect(option)}
            >
              <span className={styles.optionIcon} aria-hidden="true">
                <Icon name="pin" className={styles.iconSvg} />
              </span>
              <span className={styles.optionBody}>
                <span className={styles.optionTitle}>{option.commune.name}</span>
                <span className={styles.optionMeta}>
                  {option.commune.publishedSiteCount} di tích công khai
                </span>
              </span>
              <span className={styles.optionTag}>Địa bàn</span>
            </li>
          );
        })}

        {siteOptions.length > 0 && (
          <li role="presentation" className={styles.groupLabel}>
            Di tích gợi ý
          </li>
        )}
        {siteOptions.map(({ option, index }) => {
          const isActive = index === activeIndex;
          return (
            <li
              key={option.id}
              id={option.id}
              role="option"
              aria-selected={isActive}
              className={`${styles.option} ${isActive ? styles.optionActive : ""}`}
              onMouseDown={e => e.preventDefault()}
              onMouseEnter={() => onHover(index)}
              onClick={() => onSelect(option)}
            >
              <span className={`${styles.optionIcon} ${styles.optionIconSite}`} aria-hidden="true">
                <Icon name="temple" className={styles.iconSvg} />
              </span>
              <span className={styles.optionBody}>
                <span className={styles.optionTitle}>{option.site.name}</span>
                <span className={styles.optionMeta}>{option.site.commune.name}</span>
              </span>
              <span className={styles.optionTag}>Di tích</span>
            </li>
          );
        })}
      </ul>

      {loading && (
        <p className={styles.status} role="status">
          Đang tải gợi ý…
        </p>
      )}
      {!loading && error && (
        <p className={styles.error} role="status">
          {error}
        </p>
      )}
      {!loading && !error && showEmpty && options.length === 0 && (
        <p className={styles.status} role="status">
          {emptyMessage}
        </p>
      )}
    </div>
  );
}
