import type { PrismaClient } from "../../generated/prisma/client";
import { fold } from "../learning/catalog";

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 100;
export const SEARCH_SCAN_CAP = 500;
export const SEARCH_SCAN_TAKE = SEARCH_SCAN_CAP + 1;

const INVALID_CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export type PublicSearchItem = {
  name: string;
  slug: string;
  commune: { name: string; slug: string };
};

export type PublicSearchResult = {
  items: PublicSearchItem[];
  total: number;
};

type SearchDb = Pick<PrismaClient, "site">;

export class SearchError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "SearchError";
    this.status = status;
    this.code = code;
  }
}

export function parseSearchQuery(params: URLSearchParams): string {
  const values = params.getAll("q");
  if (values.length > 1) {
    throw new SearchError(400, "VALIDATION_ERROR", "Tham số tìm kiếm không được lặp lại.");
  }
  const raw = values[0];
  if (raw === undefined) {
    throw new SearchError(400, "VALIDATION_ERROR", "Vui lòng nhập từ khóa tìm kiếm từ 2 đến 100 ký tự.");
  }
  if (INVALID_CONTROL_CHARS.test(raw)) {
    throw new SearchError(400, "VALIDATION_ERROR", "Từ khóa tìm kiếm chứa ký tự không hợp lệ.");
  }
  const trimmed = raw.trim();
  const charCount = [...trimmed].length;
  if (charCount < SEARCH_MIN_LENGTH || charCount > SEARCH_MAX_LENGTH) {
    throw new SearchError(400, "VALIDATION_ERROR", "Từ khóa tìm kiếm cần từ 2 đến 100 ký tự.");
  }
  const normalized = fold(trimmed);
  if ([...normalized].length < SEARCH_MIN_LENGTH) {
    throw new SearchError(400, "VALIDATION_ERROR", "Từ khóa tìm kiếm cần từ 2 đến 100 ký tự.");
  }
  return normalized;
}

export function filterAndRankSites(rows: PublicSearchItem[], rawQuery: string): PublicSearchResult {
  const normalizedQuery = fold(rawQuery);
  const tokens = normalizedQuery.split(" ").filter(Boolean);
  if (!tokens.length) {
    return { items: [], total: 0 };
  }

  const ranked: { rank: number; item: PublicSearchItem }[] = [];
  for (const row of rows) {
    const foldedName = fold(row.name);
    const foldedCommune = fold(row.commune.name);
    const combined = foldedName + " " + foldedCommune;
    if (!tokens.every(token => combined.includes(token))) {
      continue;
    }

    let rank = 3;
    if (foldedName === normalizedQuery) rank = 0;
    else if (foldedName.startsWith(normalizedQuery)) rank = 1;
    else if (tokens.every(token => foldedName.includes(token))) rank = 2;

    ranked.push({
      rank,
      item: {
        name: row.name,
        slug: row.slug,
        commune: { name: row.commune.name, slug: row.commune.slug },
      },
    });
  }

  ranked.sort((a, b) =>
    a.rank - b.rank ||
    a.item.name.localeCompare(b.item.name, "vi") ||
    a.item.slug.localeCompare(b.item.slug),
  );

  const items = ranked.map(entry => entry.item);
  return { items, total: items.length };
}

export async function searchPublicSites(db: SearchDb, params: URLSearchParams): Promise<PublicSearchResult> {
  const normalizedQuery = parseSearchQuery(params);
  const rows = await db.site.findMany({
    where: { deletedAt: null, commune: { isActive: true } },
    orderBy: [{ slug: "asc" }],
    take: SEARCH_SCAN_TAKE,
    select: {
      name: true,
      slug: true,
      commune: { select: { name: true, slug: true } },
    },
  });

  if (rows.length > SEARCH_SCAN_CAP) {
    throw new SearchError(503, "SEARCH_SCOPE_EXCEEDED", "Phạm vi dữ liệu vượt quá giới hạn tìm kiếm hiện tại.");
  }

  return filterAndRankSites(rows, normalizedQuery);
}
