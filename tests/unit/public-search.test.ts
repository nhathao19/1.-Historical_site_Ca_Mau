import { afterEach, describe, expect, test, vi } from "vitest";
import {
  filterAndRankSites,
  parseSearchQuery,
  SEARCH_SCAN_CAP,
  SEARCH_SCAN_TAKE,
  SearchError,
  searchPublicSites,
  type PublicSearchItem,
} from "../../src/modules/sites/public-search";
import { publicQuery } from "../../src/modules/sites/public-http";
import { parseSearchPayload, SEARCH_PAYLOAD_CAP } from "../../src/modules/learning/site-search-validation";

const SYNTHETIC_SITES: PublicSearchItem[] = [
  { name: "Di tích Mẫu A", slug: "mau-a", commune: { name: "Xã Bắc", slug: "xa-bac" } },
  { name: "Đền Tưởng niệm Alpha", slug: "den-alpha", commune: { name: "Xã Nam", slug: "xa-nam" } },
  { name: "Khu di tích Đầm Mẫu", slug: "dam-mau", commune: { name: "Xã Tây", slug: "xa-tay" } },
  { name: "Alpha", slug: "alpha-exact", commune: { name: "Phường Đông", slug: "phuong-dong" } },
  { name: "Alpha Beta", slug: "alpha-beta", commune: { name: "Xã Nam", slug: "xa-nam" } },
  { name: "Alpha Beta", slug: "alpha-alpha", commune: { name: "Xã Bắc", slug: "xa-bac" } },
  { name: "Điểm Học tập 2", slug: "diem-2", commune: { name: "Phường Đầm Mẫu", slug: "phuong-dam-mau" } },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseSearchQuery", () => {
  test("accepts valid Vietnamese queries and normalizes whitespace/case/diacritics", () => {
    expect(parseSearchQuery(new URLSearchParams({ q: "  Đất\t\tMũi  " }))).toBe("dat mui");
    expect(parseSearchQuery(new URLSearchParams({ q: "Xã\u00a0Mẫu".normalize("NFD") }))).toBe("xa mau");
    expect(parseSearchQuery(new URLSearchParams({ q: "ab" }))).toBe("ab");
    expect(parseSearchQuery(new URLSearchParams({ q: "a".repeat(100) }))).toBe("a".repeat(100));
  });

  test("rejects missing, too short, too long, duplicate, control chars, and mark-only queries", () => {
    const cases: URLSearchParams[] = [
      new URLSearchParams(),
      new URLSearchParams({ q: "" }),
      new URLSearchParams({ q: "   " }),
      new URLSearchParams({ q: "a" }),
      new URLSearchParams({ q: "a".repeat(101) }),
      new URLSearchParams([["q", "alpha"], ["q", "beta"]]),
      new URLSearchParams({ q: "alpha\u0000beta" }),
      new URLSearchParams({ q: "alpha\u001fbeta" }),
      new URLSearchParams({ q: "alpha\u007fbeta" }),
      new URLSearchParams({ q: "\u0301\u0302" }),
    ];
    for (const params of cases) {
      expect(() => parseSearchQuery(params)).toThrowError(SearchError);
      try {
        parseSearchQuery(params);
      } catch (err) {
        expect(err).toBeInstanceOf(SearchError);
        expect((err as SearchError).status).toBe(400);
        expect((err as SearchError).code).toBe("VALIDATION_ERROR");
      }
    }
  });
});

describe("filterAndRankSites", () => {
  test("ranks exact name > prefix name > all tokens in name > cross-field, then VN locale then slug", () => {
    const result = filterAndRankSites(SYNTHETIC_SITES, "  alpha ");
    expect(result.total).toBe(4);
    expect(result.items.map(item => item.slug)).toEqual([
      "alpha-exact",
      "alpha-alpha",
      "alpha-beta",
      "den-alpha",
    ]);
  });

  test("supports accent-insensitive, NFD, Đ/đ, whitespace collapse, and multi-token across name + commune", () => {
    const res1 = filterAndRankSites(SYNTHETIC_SITES, "dam\t\tmau");
    expect(res1.total).toBe(2);
    expect(res1.items.map(item => item.slug)).toEqual(["dam-mau", "diem-2"]);

    const res2 = filterAndRankSites(SYNTHETIC_SITES, "den  nam".normalize("NFD"));
    expect(res2.total).toBe(1);
    expect(res2.items[0].slug).toBe("den-alpha");

    const res3 = filterAndRankSites(SYNTHETIC_SITES, "di tích   mẫu");
    expect(res3.total).toBe(2);
  });

  test("returns empty items and zero total when nothing matches", () => {
    expect(filterAndRankSites(SYNTHETIC_SITES, "khong ton tai")).toEqual({ items: [], total: 0 });
  });

  test("treats regex metacharacters as literal text", () => {
    expect(filterAndRankSites(SYNTHETIC_SITES, ".*+?^${}()|[]")).toEqual({ items: [], total: 0 });
  });

  test("strips unexpected extra fields from result items", () => {
    const withExtras = [
      {
        name: "Di tích Extra",
        slug: "extra",
        commune: { name: "Xã Test", slug: "xa-test", internalId: "secret-c" },
        address: "Hidden address",
        latitude: 9.1,
        longitude: 105.1,
      },
    ] as unknown as PublicSearchItem[];
    const result = filterAndRankSites(withExtras, "extra");
    expect(result).toEqual({
      items: [{ name: "Di tích Extra", slug: "extra", commune: { name: "Xã Test", slug: "xa-test" } }],
      total: 1,
    });
  });
});

describe("searchPublicSites", () => {
  test("queries DB with deletedAt=null, commune.isActive=true, take=501, and strict public select", async () => {
    const findMany = vi.fn(async () => SYNTHETIC_SITES);
    const db = { site: { findMany } } as unknown as Parameters<typeof searchPublicSites>[0];

    const result = await searchPublicSites(db, new URLSearchParams({ q: "alpha" }));

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: { deletedAt: null, commune: { isActive: true } },
      orderBy: [{ slug: "asc" }],
      take: SEARCH_SCAN_TAKE,
      select: {
        name: true,
        slug: true,
        commune: { select: { name: true, slug: true } },
      },
    });
    expect(result.total).toBe(4);
  });

  test("fails explicitly with 503 when DB returns more than 500 rows (no silent truncation)", async () => {
    const overflowRows = Array.from({ length: SEARCH_SCAN_CAP + 1 }, (_, i) => ({
      name: `Di tích ${i}`,
      slug: `di-tich-${i}`,
      commune: { name: "Xã A", slug: "xa-a" },
    }));
    const findMany = vi.fn(async () => overflowRows);
    const db = { site: { findMany } } as unknown as Parameters<typeof searchPublicSites>[0];

    await expect(
      searchPublicSites(db, new URLSearchParams({ q: "di tich" })),
    ).rejects.toMatchObject({ status: 503, code: "SEARCH_SCOPE_EXCEEDED" });
  });

  test("validates query before calling DB", async () => {
    const findMany = vi.fn(async () => []);
    const db = { site: { findMany } } as unknown as Parameters<typeof searchPublicSites>[0];

    await expect(searchPublicSites(db, new URLSearchParams({ q: "a" }))).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe("publicQuery wrapper", () => {
  test("returns Cache-Control: no-store for success, SearchError, and unexpected errors", async () => {
    const prevUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://mock:mock@127.0.0.1:5432/mock";
    const g = globalThis as typeof globalThis & { communeDb?: unknown };
    const prevDb = g.communeDb;
    g.communeDb = {};

    try {
      const okRes = await publicQuery(async () => ({ items: [], total: 0 }));
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get("Cache-Control")).toBe("no-store");
      expect(await okRes.json()).toEqual({ items: [], total: 0 });

      const errRes = await publicQuery(async () => {
        throw new SearchError(503, "SEARCH_SCOPE_EXCEEDED", "Quá giới hạn.");
      });
      expect(errRes.status).toBe(503);
      expect(errRes.headers.get("Cache-Control")).toBe("no-store");
      expect(await errRes.json()).toEqual({
        error: { code: "SEARCH_SCOPE_EXCEEDED", message: "Quá giới hạn." },
      });

      const boomRes = await publicQuery(async () => {
        throw new Error("boom");
      });
      expect(boomRes.status).toBe(500);
      expect(boomRes.headers.get("Cache-Control")).toBe("no-store");
      expect(await boomRes.json()).toEqual({
        error: {
          code: "INTERNAL_ERROR",
          message: "Không thể tải thông tin di tích. Vui lòng thử lại sau.",
        },
      });
    } finally {
      if (prevUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevUrl;
      if (prevDb === undefined) delete g.communeDb;
      else g.communeDb = prevDb;
    }
  });
});

describe("parseSearchPayload", () => {
  test("accepts valid payload and strips extra fields", () => {
    const parsed = parseSearchPayload({
      items: [
        {
          name: "Di tích Mẫu A",
          slug: "mau-a",
          commune: { name: "Xã Bắc", slug: "xa-bac", extra: "hidden" },
          address: "hidden",
        },
      ],
      total: 1,
    });
    expect(parsed).toEqual({
      items: [{ name: "Di tích Mẫu A", slug: "mau-a", commune: { name: "Xã Bắc", slug: "xa-bac" } }],
      total: 1,
    });
    expect(parseSearchPayload({ items: [], total: 0 })).toEqual({ items: [], total: 0 });
  });

  test("rejects malformed shapes, mismatched/negative/non-integer totals, and cap > 500", () => {
    const item = { name: "A", slug: "a", commune: { name: "Xã A", slug: "xa-a" } };
    const overflowItems = Array.from({ length: SEARCH_PAYLOAD_CAP + 1 }, (_, i) => ({
      name: `S${i}`,
      slug: `s-${i}`,
      commune: { name: "X", slug: "x" },
    }));
    const invalidPayloads: unknown[] = [
      null,
      [],
      {},
      { items: "nope", total: 0 },
      { items: [item], total: 0 },
      { items: [item], total: 2 },
      { items: [], total: -1 },
      { items: [item], total: 1.5 },
      { items: [item], total: "1" },
      { items: overflowItems, total: overflowItems.length },
      { items: [null], total: 1 },
      { items: [{ name: "", slug: "a", commune: { name: "X", slug: "x" } }], total: 1 },
      { items: [{ name: "A", slug: "", commune: { name: "X", slug: "x" } }], total: 1 },
      { items: [{ name: "A", slug: "a", commune: null }], total: 1 },
      { items: [{ name: "A", slug: "a", commune: { name: "", slug: "x" } }], total: 1 },
      { items: [{ name: "A", slug: "a", commune: { name: "X", slug: 123 } }], total: 1 },
    ];
    for (const payload of invalidPayloads) {
      expect(() => parseSearchPayload(payload)).toThrow("Dữ liệu tìm kiếm không hợp lệ. Vui lòng thử lại.");
    }
  });
});
