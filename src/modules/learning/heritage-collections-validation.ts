import type {
  HeritageCollectionCommuneOption,
  HeritageCollectionItem,
  HeritageCollectionsResponse,
  HeritageRank,
  HeritageTheme,
} from "../sites/heritage-collections";

const INVALID_PAYLOAD_MESSAGE = "Dữ liệu bộ sưu tập không hợp lệ. Vui lòng thử lại.";
const PAYLOAD_CAP = 200;

const RANKS = new Set<string>(["special", "national", "provincial", "unclassified"]);
const THEMES = new Set<string>(["history", "culture", "architecture", "person", "unclassified"]);

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function asOptionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error(INVALID_PAYLOAD_MESSAGE);
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asSafeHttpsUrl(value: unknown): string | null {
  const str = asOptionalString(value);
  if (!str) return null;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function parseCollectionsPayload(payload: unknown): HeritageCollectionsResponse {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    throw new Error(INVALID_PAYLOAD_MESSAGE);
  }
  const obj = payload as Record<string, unknown>;
  if (!Array.isArray(obj.items) || obj.items.length > PAYLOAD_CAP) {
    throw new Error(INVALID_PAYLOAD_MESSAGE);
  }
  if (
    typeof obj.total !== "number" ||
    !Number.isInteger(obj.total) ||
    obj.total < 0 ||
    obj.total !== obj.items.length
  ) {
    throw new Error(INVALID_PAYLOAD_MESSAGE);
  }

  const items: HeritageCollectionItem[] = obj.items.map(raw => {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    const row = raw as Record<string, unknown>;
    if (!isNonEmptyString(row.slug) || !isNonEmptyString(row.name)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    if (typeof row.commune !== "object" || row.commune === null || Array.isArray(row.commune)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    const commune = row.commune as Record<string, unknown>;
    if (!isNonEmptyString(commune.name) || !isNonEmptyString(commune.slug)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    if (typeof row.rank !== "string" || !RANKS.has(row.rank)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    if (typeof row.theme !== "string" || !THEMES.has(row.theme)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    if (!isNonEmptyString(row.rankLabel) || !isNonEmptyString(row.themeLabel)) {
      throw new Error(INVALID_PAYLOAD_MESSAGE);
    }
    return {
      slug: row.slug,
      name: row.name,
      introduction: asOptionalString(row.introduction),
      commune: { name: commune.name, slug: commune.slug },
      rank: row.rank as HeritageRank,
      rankLabel: row.rankLabel,
      theme: row.theme as HeritageTheme,
      themeLabel: row.themeLabel,
      source: asSafeHttpsUrl(row.source),
      themeSource: asSafeHttpsUrl(row.themeSource),
      rankNote: asOptionalString(row.rankNote),
      coverImageUrl: asOptionalString(row.coverImageUrl),
    };
  });

  const rawOptions =
    typeof obj.options === "object" && obj.options !== null && !Array.isArray(obj.options)
      ? (obj.options as Record<string, unknown>)
      : null;

  const communes: HeritageCollectionCommuneOption[] = [];
  if (rawOptions && Array.isArray(rawOptions.communes)) {
    for (const entry of rawOptions.communes) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        throw new Error(INVALID_PAYLOAD_MESSAGE);
      }
      const c = entry as Record<string, unknown>;
      if (!isNonEmptyString(c.slug) || !isNonEmptyString(c.name)) {
        throw new Error(INVALID_PAYLOAD_MESSAGE);
      }
      communes.push({ slug: c.slug, name: c.name });
    }
  }

  const ranks: { value: HeritageRank; label: string }[] = [];
  if (rawOptions && Array.isArray(rawOptions.ranks)) {
    for (const entry of rawOptions.ranks) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        throw new Error(INVALID_PAYLOAD_MESSAGE);
      }
      const r = entry as Record<string, unknown>;
      if (typeof r.value !== "string" || !RANKS.has(r.value) || !isNonEmptyString(r.label)) {
        throw new Error(INVALID_PAYLOAD_MESSAGE);
      }
      ranks.push({ value: r.value as HeritageRank, label: r.label });
    }
  }

  const themes: { value: HeritageTheme; label: string }[] = [];
  if (rawOptions && Array.isArray(rawOptions.themes)) {
    for (const entry of rawOptions.themes) {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
        throw new Error(INVALID_PAYLOAD_MESSAGE);
      }
      const t = entry as Record<string, unknown>;
      if (typeof t.value !== "string" || !THEMES.has(t.value) || !isNonEmptyString(t.label)) {
        throw new Error(INVALID_PAYLOAD_MESSAGE);
      }
      themes.push({ value: t.value as HeritageTheme, label: t.label });
    }
  }

  const rawFilters =
    typeof obj.filters === "object" && obj.filters !== null && !Array.isArray(obj.filters)
      ? (obj.filters as Record<string, unknown>)
      : {};

  return {
    items,
    total: obj.total,
    filters: {
      commune: asOptionalString(rawFilters.commune),
      rank:
        typeof rawFilters.rank === "string" && RANKS.has(rawFilters.rank)
          ? (rawFilters.rank as HeritageRank)
          : null,
      theme:
        typeof rawFilters.theme === "string" && THEMES.has(rawFilters.theme)
          ? (rawFilters.theme as HeritageTheme)
          : null,
    },
    options: { communes, ranks, themes },
  };
}
