import type { PrismaClient } from "../../generated/prisma/client";
import { mediaUrl } from "../media/delivery";

export const HERITAGE_RANKS = ["special", "national", "provincial", "unclassified"] as const;
export type HeritageRank = (typeof HERITAGE_RANKS)[number];

export const HERITAGE_RANK_LABELS: Readonly<Record<HeritageRank, string>> = {
  special: "Di tích quốc gia đặc biệt",
  national: "Di tích quốc gia",
  provincial: "Di tích cấp tỉnh",
  unclassified: "Chưa phân loại",
};

export const HERITAGE_THEMES = [
  "history",
  "culture",
  "architecture",
  "person",
  "unclassified",
] as const;
export type HeritageTheme = (typeof HERITAGE_THEMES)[number];

export const HERITAGE_THEME_LABELS: Readonly<Record<HeritageTheme, string>> = {
  history: "Lịch sử",
  culture: "Văn hóa",
  architecture: "Kiến trúc",
  person: "Nhân vật",
  unclassified: "Chưa phân loại",
};

export const COLLECTIONS_MAX_ITEMS = 200;
export const COLLECTIONS_QUERY_TAKE = COLLECTIONS_MAX_ITEMS + 1;
export const COLLECTIONS_INTRO_MAX_LENGTH = 240;

const COMMUNE_SLUG_MAX_LENGTH = 220;
const SLUG_PATTERN = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;
const INVALID_CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export type HeritageCollectionMeta = {
  readonly rank?: HeritageRank;
  readonly theme?: HeritageTheme;
  readonly source?: string;
  readonly rankNote?: string;
  readonly themeSource?: string;
};

export type HeritageCollectionRegistry = Readonly<Record<string, HeritageCollectionMeta>>;

/**
 * Typed allowlist of public, verified historical/cultural heritage sites (Site records only;
 * never TraditionArticle or active unit/office locations).
 *
 * Only seed entries whose rank/theme are explicitly evidenced by approved public editorial
 * sources in this repository (`scripts/editorial/special.ts`). Leave unverified rank/theme
 * omitted or set to `"unclassified"` ("Chưa phân loại") rather than guessing.
 */
export const HERITAGE_COLLECTION_REGISTRY: HeritageCollectionRegistry = {
  "ben-vam-lung": {
    rank: "special",
    theme: "history",
    rankNote: "Quyết định 1473/QĐ-TTg (26/11/2024)",
    source:
      "https://bvhttdl.gov.vn/Pages/chi-tiet.aspx?url=/bao-ton-di-tich-ben-vam-lung-diem-cuoi-duong-ho-chi-minh-tren-bien-2025042506024871.htm",
  },
  "can-cu-cai-chanh": {
    rank: "special",
    theme: "history",
    rankNote: "Quyết định 2280/QĐ-TTg (31/12/2020)",
    source: "https://dsvh.gov.vn/can-cu-cai-chanh-tinh-bac-lieu-3305",
  },
  "thap-co-vinh-hung": {
    rank: "special",
    theme: "culture",
    rankNote: "Quyết định 694/QĐ-TTg (18/07/2024)",
    source:
      "https://bvhttdl.gov.vn/Pages/chi-tiet.aspx?url=/xep-hang-3-di-tich-quoc-gia-dac-biet-20240719083542621.htm",
    themeSource: "https://dsvh.gov.vn/thap-vinh-hung-tinh-bac-lieu-22173",
  },
};

export type HeritageCollectionFilters = {
  commune: string | null;
  rank: HeritageRank | null;
  theme: HeritageTheme | null;
};

export type HeritageCollectionItem = {
  slug: string;
  name: string;
  introduction: string | null;
  commune: { name: string; slug: string };
  rank: HeritageRank;
  rankLabel: string;
  theme: HeritageTheme;
  themeLabel: string;
  source: string | null;
  themeSource: string | null;
  rankNote: string | null;
  coverImageUrl: string | null;
};

export type HeritageCollectionsResponse = {
  items: HeritageCollectionItem[];
  total: number;
  filters: HeritageCollectionFilters;
  options: {
    ranks: readonly { value: HeritageRank; label: string }[];
    themes: readonly { value: HeritageTheme; label: string }[];
  };
};

type CollectionsDb = Pick<PrismaClient, "site">;

export class CollectionError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "CollectionError";
    this.status = status;
    this.code = code;
  }
}

export const HERITAGE_RANK_OPTIONS = HERITAGE_RANKS.map(value => ({
  value,
  label: HERITAGE_RANK_LABELS[value],
}));

export const HERITAGE_THEME_OPTIONS = HERITAGE_THEMES.map(value => ({
  value,
  label: HERITAGE_THEME_LABELS[value],
}));

const VALID_RANKS = new Set<string>(HERITAGE_RANKS);
const VALID_THEMES = new Set<string>(HERITAGE_THEMES);

export function safePublicHttpsUrl(value: string | undefined): string | null {
  if (!value || INVALID_CONTROL_CHARS.test(value) || value.trim() !== value) {
    return null;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function getHeritageCollectionMeta(
  slug: string,
  registry: HeritageCollectionRegistry = HERITAGE_COLLECTION_REGISTRY,
): {
  rank: HeritageRank;
  theme: HeritageTheme;
  source: string | null;
  themeSource: string | null;
  rankNote: string | null;
} | null {
  if (!Object.prototype.hasOwnProperty.call(registry, slug)) {
    return null;
  }
  const entry = registry[slug];
  if (!entry || typeof entry !== "object") {
    return null;
  }
  const rank: HeritageRank =
    entry.rank && VALID_RANKS.has(entry.rank) ? entry.rank : "unclassified";
  const theme: HeritageTheme =
    entry.theme && VALID_THEMES.has(entry.theme) ? entry.theme : "unclassified";
  const rankNote =
    typeof entry.rankNote === "string" && entry.rankNote.trim().length > 0
      ? entry.rankNote.trim()
      : null;

  return {
    rank,
    theme,
    source: safePublicHttpsUrl(entry.source),
    themeSource: safePublicHttpsUrl(entry.themeSource),
    rankNote,
  };
}

function readSingleParam(params: URLSearchParams, name: string): string | null {
  const values = params.getAll(name);
  if (values.length > 1) {
    throw new CollectionError(400, "VALIDATION_ERROR", `Tham số ${name} không được lặp lại.`);
  }
  if (values.length === 0) {
    return null;
  }
  const raw = values[0];
  if (INVALID_CONTROL_CHARS.test(raw)) {
    throw new CollectionError(400, "VALIDATION_ERROR", `Tham số ${name} chứa ký tự không hợp lệ.`);
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new CollectionError(400, "VALIDATION_ERROR", `Tham số ${name} không được để trống.`);
  }
  return trimmed;
}

export function parseCollectionFilters(params: URLSearchParams): HeritageCollectionFilters {
  const communeRaw = readSingleParam(params, "commune");
  if (
    communeRaw !== null &&
    ([...communeRaw].length > COMMUNE_SLUG_MAX_LENGTH || !SLUG_PATTERN.test(communeRaw))
  ) {
    throw new CollectionError(400, "VALIDATION_ERROR", "Mã địa phương (commune) không hợp lệ.");
  }

  const rankRaw = readSingleParam(params, "rank");
  if (rankRaw !== null && !VALID_RANKS.has(rankRaw)) {
    throw new CollectionError(400, "VALIDATION_ERROR", "Cấp xếp hạng (rank) không hợp lệ.");
  }

  const themeRaw = readSingleParam(params, "theme");
  if (themeRaw !== null && !VALID_THEMES.has(themeRaw)) {
    throw new CollectionError(400, "VALIDATION_ERROR", "Chủ đề (theme) không hợp lệ.");
  }

  return {
    commune: communeRaw,
    rank: rankRaw as HeritageRank | null,
    theme: themeRaw as HeritageTheme | null,
  };
}

function formatShortIntroduction(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return null;
  const chars = [...normalized];
  if (chars.length <= COLLECTIONS_INTRO_MAX_LENGTH) return normalized;
  return chars.slice(0, COLLECTIONS_INTRO_MAX_LENGTH - 1).join("").trimEnd() + "…";
}

function selectAllowlistedSlugs(
  registry: HeritageCollectionRegistry,
  filters: HeritageCollectionFilters,
): string[] {
  const slugs = Object.keys(registry);
  if (slugs.length > COLLECTIONS_MAX_ITEMS) {
    throw new CollectionError(
      503,
      "COLLECTION_SCOPE_EXCEEDED",
      "Phạm vi bộ sưu tập vượt quá giới hạn hiện tại.",
    );
  }
  return slugs.filter(slug => {
    const meta = getHeritageCollectionMeta(slug, registry);
    if (!meta) return false;
    if (filters.rank !== null && meta.rank !== filters.rank) return false;
    if (filters.theme !== null && meta.theme !== filters.theme) return false;
    return true;
  });
}

function emptyResponse(filters: HeritageCollectionFilters): HeritageCollectionsResponse {
  return {
    items: [],
    total: 0,
    filters,
    options: {
      ranks: HERITAGE_RANK_OPTIONS,
      themes: HERITAGE_THEME_OPTIONS,
    },
  };
}

export async function listHeritageCollections(
  db: CollectionsDb,
  params: URLSearchParams,
  options?: {
    origin?: string;
    registry?: HeritageCollectionRegistry;
  },
): Promise<HeritageCollectionsResponse> {
  const filters = parseCollectionFilters(params);
  const registry = options?.registry ?? HERITAGE_COLLECTION_REGISTRY;
  const matchingSlugs = selectAllowlistedSlugs(registry, filters);

  if (matchingSlugs.length === 0) {
    return emptyResponse(filters);
  }

  const rows = await db.site.findMany({
    where: {
      slug: { in: matchingSlugs },
      deletedAt: null,
      commune: {
        isActive: true,
        ...(filters.commune ? { slug: filters.commune } : {}),
      },
    },
    orderBy: [{ name: "asc" }, { slug: "asc" }],
    take: COLLECTIONS_QUERY_TAKE,
    select: {
      slug: true,
      name: true,
      introduction: true,
      commune: {
        select: {
          name: true,
          slug: true,
        },
      },
      media: {
        where: {
          mediaType: "IMAGE",
          status: "READY",
          objectDeletedAt: null,
          deletionRequestedAt: null,
        },
        orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
        take: 1,
        select: { objectKey: true },
      },
    },
  });

  if (rows.length > COLLECTIONS_MAX_ITEMS) {
    throw new CollectionError(
      503,
      "COLLECTION_SCOPE_EXCEEDED",
      "Phạm vi bộ sưu tập vượt quá giới hạn hiện tại.",
    );
  }

  const items: HeritageCollectionItem[] = [];
  for (const row of rows) {
    const meta = getHeritageCollectionMeta(row.slug, registry);
    if (!meta) continue;
    if (filters.rank !== null && meta.rank !== filters.rank) continue;
    if (filters.theme !== null && meta.theme !== filters.theme) continue;
    if (filters.commune !== null && row.commune.slug !== filters.commune) continue;

    const coverImageUrl = row.media.length
      ? mediaUrl(options?.origin, row.media[0].objectKey)
      : null;

    items.push({
      slug: row.slug,
      name: row.name,
      introduction: formatShortIntroduction(row.introduction),
      commune: {
        name: row.commune.name,
        slug: row.commune.slug,
      },
      rank: meta.rank,
      rankLabel: HERITAGE_RANK_LABELS[meta.rank],
      theme: meta.theme,
      themeLabel: HERITAGE_THEME_LABELS[meta.theme],
      source: meta.source,
      themeSource: meta.themeSource,
      rankNote: meta.rankNote,
      coverImageUrl,
    });
  }

  items.sort((a, b) => a.name.localeCompare(b.name, "vi") || a.slug.localeCompare(b.slug));

  return {
    items,
    total: items.length,
    filters,
    options: {
      ranks: HERITAGE_RANK_OPTIONS,
      themes: HERITAGE_THEME_OPTIONS,
    },
  };
}
