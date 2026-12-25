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
 * sources (`scripts/editorial/special.ts` and DUKE-verified review list). Classified ranks
 * fail closed to `"unclassified"` unless backed by a valid HTTPS `source`; classified themes
 * fail closed unless backed by a valid HTTPS `themeSource` or `source`.
 */
export const HERITAGE_COLLECTION_REGISTRY: HeritageCollectionRegistry = {
  // 3 Di tích quốc gia đặc biệt (scripts/editorial/special.ts)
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
  // 5 Di tích quốc gia (kiến trúc) — DUKE-verified
  "thanh-hoang-co-mieu-chua-minh": {
    rank: "national",
    theme: "architecture",
    rankNote: "QĐ 30-2000-QĐ/BVHTT (24/11/2000)",
    source:
      "https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/th%C3%A0nh-ho%C3%A0ng-c%E1%BB%95-mi%E1%BA%BFu-ch%C3%B9a-minh",
  },
  "phuoc-duc-co-mieu-chua-bang": {
    rank: "national",
    theme: "architecture",
    rankNote: "QĐ 30/2000/QĐ-BVHTT (24/11/2000)",
    source:
      "https://www.camauditich.edu.vn/di-t%C3%ADch-c%E1%BA%A5p-qu%E1%BB%91c-gia-24/8-ph%C6%B0%E1%BB%9Bc-%C4%91%E1%BB%A9c-c%E1%BB%95-mi%E1%BA%BFu-ch%C3%B9a-bang",
  },
  "mieu-ong-bon-tra-kha": {
    rank: "national",
    theme: "architecture",
    rankNote: "QĐ 70/2005/QĐ-BVHTT (16/11/2005)",
    source:
      "https://baocamau.vn/mieu-ong-bon-di-tich-kien-truc-nghe-thuat-cap-quoc-gia-giau-gia-tri-van-hoa-lich-su-a76381.html",
  },
  "dinh-tan-hung-bac-lieu": {
    rank: "national",
    theme: "architecture",
    rankNote: "QĐ 963/QĐ-BVHTTDL (01/04/2014)",
    source:
      "https://baocamau.vn/don-nhan-bang-xep-hang-di-tich-kien-truc-nghe-thuat-quoc-gia-dinh-tan-hung-va-thien-hau-cung-a62675.html",
  },
  "thien-hau-cung-bac-lieu": {
    rank: "national",
    theme: "architecture",
    rankNote: "QĐ 964/QĐ-BVHTTDL (01/04/2014)",
    source:
      "https://baocamau.vn/don-nhan-bang-xep-hang-di-tich-kien-truc-nghe-thuat-quoc-gia-dinh-tan-hung-va-thien-hau-cung-a62675.html",
  },
  // 3 Di tích cấp tỉnh — DUKE-verified
  "nha-cong-tu-bac-lieu": {
    rank: "provincial",
    theme: "architecture",
    rankNote: "QĐ 723/QĐ-UBND (18/04/2019)",
    source:
      "https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/nh%C3%A0-c%C3%B4ng-t%E1%BB%AD-b%E1%BA%A1c-li%C3%AAu-nh%C3%A0-s%E1%BB%91-15",
  },
  "can-cu-tinh-uy-lung-la-nha-the": {
    rank: "provincial",
    theme: "history",
    rankNote: "QĐ 373/QĐ-UBND (11/06/2007)",
    source:
      "https://sites.google.com/site/banquanlyditichtinhcamau/di-t%C3%ADch-%C4%91%C3%A3-x%E1%BA%BFp-h%E1%BA%A1ng/c%C4%83n-c%E1%BB%A9-t%E1%BB%89nh-%E1%BB%A7y-t%E1%BA%A1i-lung-l%C3%A1-nh%C3%A0-th%E1%BB%83",
  },
  "dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau": {
    rank: "provincial",
    theme: "history",
    rankNote: "QĐ 1689/QĐ-UBND (21/09/2023)",
    source: "https://congbao.camau.gov.vn/?num=2652",
    themeSource:
      "https://www.camauditich.edu.vn/di-t%C3%ADch-c%E1%BA%A5p-t%E1%BB%89nh-84/55-%C4%91%E1%BB%8Ba-%C4%91i%E1%BB%83m-th%C3%A0nh-l%E1%BA%ADp-l%E1%BB%B1c-l%C6%B0%E1%BB%A3ng-thanh-ni%C3%AAn-xung-phong-t%E1%BB%89nh-c%C3%A0-mau",
  },
  // 3 Di tích chưa phân loại cấp hiện hành — DUKE-verified themeSource only
  "khu-luu-niem-nhac-si-cao-van-lau": {
    rank: "unclassified",
    theme: "person",
    themeSource:
      "https://bvhttdl.gov.vn/Pages/chi-tiet.aspx?url=%2Ftham-khu-luu-niem-nhac-si-cao-van-lau-nguoi-khai-sinh-don-ca-tai-tu-nam-bo-a623396.htm",
  },
  "cai-nhuc-tan-thanh": {
    rank: "unclassified",
    theme: "person",
    themeSource:
      "https://baocamau.vn/index.php/khanh-thanh-nha-tuong-niem-cai-nhuc-tan-thanh-a30024.html",
  },
  "dinh-than-tan-thanh": {
    rank: "unclassified",
    theme: "culture",
    themeSource: "https://baocamau.vn/sac-than-o-dinh-tan-thanh-a27476.html",
  },
};

export type HeritageCollectionFilters = {
  commune: string | null;
  rank: HeritageRank | null;
  theme: HeritageTheme | null;
};

export type HeritageCollectionCommuneOption = {
  slug: string;
  name: string;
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
    communes: HeritageCollectionCommuneOption[];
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

  const verifiedSource = safePublicHttpsUrl(entry.source);
  const verifiedThemeSource = safePublicHttpsUrl(entry.themeSource);
  const rawRank: HeritageRank =
    entry.rank && VALID_RANKS.has(entry.rank) ? entry.rank : "unclassified";
  const rawTheme: HeritageTheme =
    entry.theme && VALID_THEMES.has(entry.theme) ? entry.theme : "unclassified";

  // Fail closed: classified rank requires a valid HTTPS source; otherwise unclassified with null note.
  const rank: HeritageRank =
    rawRank !== "unclassified" && verifiedSource ? rawRank : "unclassified";
  const source = rank !== "unclassified" ? verifiedSource : null;
  const rankNote =
    rank !== "unclassified" &&
    typeof entry.rankNote === "string" &&
    entry.rankNote.trim().length > 0
      ? entry.rankNote.trim()
      : null;

  // Fail closed: classified theme requires a valid HTTPS themeSource or source.
  const theme: HeritageTheme =
    rawTheme !== "unclassified" && (verifiedThemeSource || verifiedSource)
      ? rawTheme
      : "unclassified";
  const themeSource =
    theme !== "unclassified" ? (verifiedThemeSource ?? verifiedSource) : null;

  return {
    rank,
    theme,
    source,
    themeSource,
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

function getAllAllowlistedSlugs(registry: HeritageCollectionRegistry): string[] {
  const slugs = Object.keys(registry);
  if (slugs.length > COLLECTIONS_MAX_ITEMS) {
    throw new CollectionError(
      503,
      "COLLECTION_SCOPE_EXCEEDED",
      "Phạm vi bộ sưu tập vượt quá giới hạn hiện tại.",
    );
  }
  return slugs;
}

function emptyResponse(filters: HeritageCollectionFilters): HeritageCollectionsResponse {
  return {
    items: [],
    total: 0,
    filters,
    options: {
      communes: [],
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
  const allSlugs = getAllAllowlistedSlugs(registry);

  if (allSlugs.length === 0) {
    return emptyResponse(filters);
  }

  // Query all allowlisted active sites so locality options stay stable across active filters.
  const rows = await db.site.findMany({
    where: {
      slug: { in: allSlugs },
      deletedAt: null,
      commune: { isActive: true },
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

  const communeMap = new Map<string, string>();
  const items: HeritageCollectionItem[] = [];

  for (const row of rows) {
    const meta = getHeritageCollectionMeta(row.slug, registry);
    if (!meta) continue;

    if (!communeMap.has(row.commune.slug)) {
      communeMap.set(row.commune.slug, row.commune.name);
    }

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

  const communes: HeritageCollectionCommuneOption[] = Array.from(
    communeMap.entries(),
    ([slug, name]) => ({ slug, name }),
  ).sort((a, b) => a.name.localeCompare(b.name, "vi") || a.slug.localeCompare(b.slug));

  return {
    items,
    total: items.length,
    filters,
    options: {
      communes,
      ranks: HERITAGE_RANK_OPTIONS,
      themes: HERITAGE_THEME_OPTIONS,
    },
  };
}
