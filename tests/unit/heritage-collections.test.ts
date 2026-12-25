import { afterEach, describe, expect, test, vi } from "vitest";
import {
  CollectionError,
  COLLECTIONS_INTRO_MAX_LENGTH,
  COLLECTIONS_MAX_ITEMS,
  COLLECTIONS_QUERY_TAKE,
  getHeritageCollectionMeta,
  HERITAGE_COLLECTION_REGISTRY,
  HERITAGE_RANK_LABELS,
  HERITAGE_THEME_LABELS,
  listHeritageCollections,
  parseCollectionFilters,
  safePublicHttpsUrl,
  type HeritageCollectionRegistry,
} from "../../src/modules/sites/heritage-collections";
import { DeliveryUnavailable } from "../../src/modules/media/delivery";
import { publicQuery } from "../../src/modules/sites/public-http";

const TEST_ORIGIN = "https://media.example.test";

const SYNTHETIC_REGISTRY: HeritageCollectionRegistry = {
  "site-alpha": {
    rank: "special",
    theme: "history",
    rankNote: "Quyết định mẫu 01",
    source: "https://example.gov.vn/site-alpha",
  },
  "site-beta": {
    rank: "national",
    theme: "architecture",
    source: "https://example.gov.vn/site-beta",
  },
  "site-unclassified": {
    source: "http://insecure.example.com/should-be-dropped",
  },
  "site-explicit-unclassified": {
    rank: "unclassified",
    theme: "unclassified",
  },
};

type SyntheticRow = {
  slug: string;
  name: string;
  introduction: string | null;
  commune: { name: string; slug: string; [extra: string]: unknown };
  media: { objectKey: string }[];
  [extra: string]: unknown;
};

function makeSyntheticRows(): SyntheticRow[] {
  return [
    {
      slug: "site-beta",
      name: "Đình mẫu Beta",
      introduction: "  Giới thiệu   ngắn gọn   về đình mẫu.  ",
      commune: { name: "Xã Bắc", slug: "xa-bac", internalCode: "secret-c" },
      media: [{ objectKey: "media/11111111-1111-4111-8111-111111111111" }],
      address: "123 Secret Street",
      latitude: 9.1234,
      longitude: 105.5678,
      article: { sections: ["private raw article"] },
      deletedAt: null,
      internalId: "uuid-secret",
    },
    {
      slug: "site-alpha",
      name: "Căn cứ mẫu Alpha",
      introduction: "A".repeat(COLLECTIONS_INTRO_MAX_LENGTH + 40),
      commune: { name: "Xã Nam", slug: "xa-nam" },
      media: [],
    },
    {
      slug: "site-unclassified",
      name: "Di tích mẫu Chưa phân loại",
      introduction: "   ",
      commune: { name: "Xã Bắc", slug: "xa-bac" },
      media: [{ objectKey: "media/22222222-2222-4222-8222-222222222222" }],
    },
    {
      slug: "unregistered-site",
      name: "Địa điểm không thuộc danh mục",
      introduction: "Không được xuất hiện.",
      commune: { name: "Xã Nam", slug: "xa-nam" },
      media: [],
    },
    {
      slug: "toString",
      name: "Prototype Key Site",
      introduction: "Không được khớp prototype.",
      commune: { name: "Xã Nam", slug: "xa-nam" },
      media: [],
    },
  ];
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("HERITAGE_COLLECTION_REGISTRY", () => {
  test("seeds only the 3 verified special national heritage sites from special.ts", () => {
    expect(Object.keys(HERITAGE_COLLECTION_REGISTRY).sort()).toEqual([
      "ben-vam-lung",
      "can-cu-cai-chanh",
      "thap-co-vinh-hung",
    ]);

    for (const slug of Object.keys(HERITAGE_COLLECTION_REGISTRY)) {
      const meta = getHeritageCollectionMeta(slug);
      expect(meta).not.toBeNull();
      expect(meta?.rank).toBe("special");
      expect(meta?.source).toMatch(/^https:\/\//);
    }
  });

  test("returns null for unregistered and prototype slugs", () => {
    expect(getHeritageCollectionMeta("unknown-slug")).toBeNull();
    expect(getHeritageCollectionMeta("constructor")).toBeNull();
    expect(getHeritageCollectionMeta("toString")).toBeNull();
    expect(getHeritageCollectionMeta("__proto__")).toBeNull();
  });

  test("resolves omitted rank/theme to unclassified with Chưa phân loại label", () => {
    const meta = getHeritageCollectionMeta("site-unclassified", SYNTHETIC_REGISTRY);
    expect(meta).toEqual({
      rank: "unclassified",
      theme: "unclassified",
      source: null,
      themeSource: null,
      rankNote: null,
    });
    expect(HERITAGE_RANK_LABELS.unclassified).toBe("Chưa phân loại");
    expect(HERITAGE_THEME_LABELS.unclassified).toBe("Chưa phân loại");
  });
});

describe("safePublicHttpsUrl", () => {
  test("accepts valid public https URLs and rejects unsafe schemes, credentials, whitespace, or control chars", () => {
    expect(safePublicHttpsUrl("https://dsvh.gov.vn/test")).toBe("https://dsvh.gov.vn/test");
    expect(safePublicHttpsUrl("http://dsvh.gov.vn/test")).toBeNull();
    expect(safePublicHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safePublicHttpsUrl("https://user:pass@example.com/a")).toBeNull();
    expect(safePublicHttpsUrl(" https://example.com/a ")).toBeNull();
    expect(safePublicHttpsUrl("https://example.com/\u0000a")).toBeNull();
    expect(safePublicHttpsUrl(undefined)).toBeNull();
  });
});

describe("parseCollectionFilters", () => {
  test("accepts empty params and valid commune, rank, and theme filters", () => {
    expect(parseCollectionFilters(new URLSearchParams())).toEqual({
      commune: null,
      rank: null,
      theme: null,
    });
    expect(
      parseCollectionFilters(
        new URLSearchParams({
          commune: "xa-phan-ngoc-hien",
          rank: "special",
          theme: "history",
        }),
      ),
    ).toEqual({
      commune: "xa-phan-ngoc-hien",
      rank: "special",
      theme: "history",
    });
  });

  test("rejects duplicate, empty, invalid enum, control char, and malformed commune params", () => {
    const invalidParams: URLSearchParams[] = [
      new URLSearchParams([["rank", "special"], ["rank", "national"]]),
      new URLSearchParams([["theme", "history"], ["theme", "culture"]]),
      new URLSearchParams([["commune", "xa-a"], ["commune", "xa-b"]]),
      new URLSearchParams({ rank: "unknown" }),
      new URLSearchParams({ theme: "legend" }),
      new URLSearchParams({ rank: "" }),
      new URLSearchParams({ theme: "   " }),
      new URLSearchParams({ commune: "../etc/passwd" }),
      new URLSearchParams({ commune: "xa\u0000bac" }),
      new URLSearchParams({ commune: "a".repeat(221) }),
    ];

    for (const params of invalidParams) {
      expect(() => parseCollectionFilters(params)).toThrowError(CollectionError);
      try {
        parseCollectionFilters(params);
      } catch (err) {
        expect(err).toBeInstanceOf(CollectionError);
        expect((err as CollectionError).status).toBe(400);
        expect((err as CollectionError).code).toBe("VALIDATION_ERROR");
      }
    }
  });
});

describe("listHeritageCollections", () => {
  test("queries DB with allowlist, deletedAt=null, commune.isActive=true, safe media filters, and strict select", async () => {
    const findMany = vi.fn(async () => makeSyntheticRows());
    const db = { site: { findMany } } as unknown as Parameters<typeof listHeritageCollections>[0];

    const result = await listHeritageCollections(db, new URLSearchParams(), {
      origin: TEST_ORIGIN,
      registry: SYNTHETIC_REGISTRY,
    });

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        slug: { in: Object.keys(SYNTHETIC_REGISTRY) },
        deletedAt: null,
        commune: { isActive: true },
      },
      orderBy: [{ name: "asc" }, { slug: "asc" }],
      take: COLLECTIONS_QUERY_TAKE,
      select: {
        slug: true,
        name: true,
        introduction: true,
        commune: { select: { name: true, slug: true } },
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

    // Unregistered and prototype-keyed rows are excluded; remaining sorted deterministically (vi).
    expect(result.total).toBe(3);
    expect(result.items.map(item => item.slug)).toEqual([
      "site-alpha",
      "site-unclassified",
      "site-beta",
    ]);

    // Safe cover image URL and null when absent.
    const alpha = result.items[0];
    expect(alpha.coverImageUrl).toBeNull();
    expect(alpha.introduction).toHaveLength(COLLECTIONS_INTRO_MAX_LENGTH);
    expect(alpha.introduction?.endsWith("…")).toBe(true);

    const unclassified = result.items[1];
    expect(unclassified.rank).toBe("unclassified");
    expect(unclassified.rankLabel).toBe("Chưa phân loại");
    expect(unclassified.theme).toBe("unclassified");
    expect(unclassified.themeLabel).toBe("Chưa phân loại");
    expect(unclassified.source).toBeNull();
    expect(unclassified.introduction).toBeNull();
    expect(unclassified.coverImageUrl).toBe(
      `${TEST_ORIGIN}/media/22222222-2222-4222-8222-222222222222`,
    );

    // No private/extra fields leaked (address, coords, article, internal ids).
    const beta = result.items[2];
    expect(beta).toEqual({
      slug: "site-beta",
      name: "Đình mẫu Beta",
      introduction: "Giới thiệu ngắn gọn về đình mẫu.",
      commune: { name: "Xã Bắc", slug: "xa-bac" },
      rank: "national",
      rankLabel: "Di tích quốc gia",
      theme: "architecture",
      themeLabel: "Kiến trúc",
      source: "https://example.gov.vn/site-beta",
      themeSource: null,
      rankNote: null,
      coverImageUrl: `${TEST_ORIGIN}/media/11111111-1111-4111-8111-111111111111`,
    });
    expect("address" in beta).toBe(false);
    expect("latitude" in beta).toBe(false);
    expect("longitude" in beta).toBe(false);
    expect("article" in beta).toBe(false);
    expect("internalId" in beta).toBe(false);
    expect("deletedAt" in beta).toBe(false);
  });

  test("filters by commune, rank, and theme individually and together", async () => {
    const findMany = vi.fn(async () => makeSyntheticRows());
    const db = { site: { findMany } } as unknown as Parameters<typeof listHeritageCollections>[0];

    const byRank = await listHeritageCollections(
      db,
      new URLSearchParams({ rank: "unclassified" }),
      { origin: TEST_ORIGIN, registry: SYNTHETIC_REGISTRY },
    );
    expect(byRank.items.map(i => i.slug)).toEqual(["site-unclassified"]);
    expect(byRank.total).toBe(1);

    const byCommuneAndTheme = await listHeritageCollections(
      db,
      new URLSearchParams({ commune: "xa-bac", theme: "architecture" }),
      { origin: TEST_ORIGIN, registry: SYNTHETIC_REGISTRY },
    );
    expect(byCommuneAndTheme.items.map(i => i.slug)).toEqual(["site-beta"]);
    expect(byCommuneAndTheme.total).toBe(1);
    expect(findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          slug: { in: ["site-beta"] },
          commune: { isActive: true, slug: "xa-bac" },
        }),
      }),
    );
  });

  test("returns empty response without calling DB when no allowlisted slug matches filters", async () => {
    const findMany = vi.fn(async () => []);
    const db = { site: { findMany } } as unknown as Parameters<typeof listHeritageCollections>[0];

    const result = await listHeritageCollections(
      db,
      new URLSearchParams({ theme: "person" }),
      { origin: TEST_ORIGIN, registry: SYNTHETIC_REGISTRY },
    );
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  test("validates query before calling DB", async () => {
    const findMany = vi.fn(async () => []);
    const db = { site: { findMany } } as unknown as Parameters<typeof listHeritageCollections>[0];

    await expect(
      listHeritageCollections(db, new URLSearchParams({ rank: "invalid" }), {
        origin: TEST_ORIGIN,
        registry: SYNTHETIC_REGISTRY,
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    expect(findMany).not.toHaveBeenCalled();
  });

  test("fails explicitly with 503 when registry or DB rows exceed max 200 bound", async () => {
    const findMany = vi.fn(async () => []);
    const db = { site: { findMany } } as unknown as Parameters<typeof listHeritageCollections>[0];

    const oversizedRegistry: Record<string, { rank: "unclassified" }> = {};
    for (let i = 0; i <= COLLECTIONS_MAX_ITEMS; i++) {
      oversizedRegistry[`site-${i}`] = { rank: "unclassified" };
    }

    await expect(
      listHeritageCollections(db, new URLSearchParams(), {
        origin: TEST_ORIGIN,
        registry: oversizedRegistry,
      }),
    ).rejects.toMatchObject({ status: 503, code: "COLLECTION_SCOPE_EXCEEDED" });
    expect(findMany).not.toHaveBeenCalled();

    const overflowRows = Array.from({ length: COLLECTIONS_MAX_ITEMS + 1 }, (_, i) => ({
      slug: `site-${i}`,
      name: `Di tích ${i}`,
      introduction: null,
      commune: { name: "Xã A", slug: "xa-a" },
      media: [],
    }));
    const findManyOverflow = vi.fn(async () => overflowRows);
    const dbOverflow = { site: { findMany: findManyOverflow } } as unknown as Parameters<
      typeof listHeritageCollections
    >[0];

    await expect(
      listHeritageCollections(dbOverflow, new URLSearchParams(), {
        origin: TEST_ORIGIN,
        registry: SYNTHETIC_REGISTRY,
      }),
    ).rejects.toMatchObject({ status: 503, code: "COLLECTION_SCOPE_EXCEEDED" });
  });

  test("propagates DeliveryUnavailable when media origin is missing for a READY image", async () => {
    const findMany = vi.fn(async () => makeSyntheticRows());
    const db = { site: { findMany } } as unknown as Parameters<typeof listHeritageCollections>[0];

    await expect(
      listHeritageCollections(db, new URLSearchParams(), {
        origin: undefined,
        registry: SYNTHETIC_REGISTRY,
      }),
    ).rejects.toBeInstanceOf(DeliveryUnavailable);
  });
});

describe("publicQuery wrapper for CollectionError", () => {
  test("returns 400/503 with Cache-Control: no-store for CollectionError", async () => {
    const prevUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "postgresql://mock:mock@127.0.0.1:5432/mock";
    const g = globalThis as typeof globalThis & { communeDb?: unknown };
    const prevDb = g.communeDb;
    g.communeDb = {};

    try {
      const badReq = await publicQuery(async () => {
        throw new CollectionError(400, "VALIDATION_ERROR", "Tham số không hợp lệ.");
      });
      expect(badReq.status).toBe(400);
      expect(badReq.headers.get("Cache-Control")).toBe("no-store");
      expect(await badReq.json()).toEqual({
        error: { code: "VALIDATION_ERROR", message: "Tham số không hợp lệ." },
      });

      const scopeErr = await publicQuery(async () => {
        throw new CollectionError(503, "COLLECTION_SCOPE_EXCEEDED", "Vượt giới hạn.");
      });
      expect(scopeErr.status).toBe(503);
      expect(scopeErr.headers.get("Cache-Control")).toBe("no-store");
      expect(await scopeErr.json()).toEqual({
        error: { code: "COLLECTION_SCOPE_EXCEEDED", message: "Vượt giới hạn." },
      });
    } finally {
      if (prevUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevUrl;
      if (prevDb === undefined) delete g.communeDb;
      else g.communeDb = prevDb;
    }
  });
});
