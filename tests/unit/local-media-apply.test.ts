import { createHash } from "node:crypto";
import { afterEach, describe, expect, test, vi } from "vitest";
import { validateSnapshot } from "../../src/modules/communes/boundary-validation";
import { originals } from "../../src/modules/traditions/content";
import type { PrismaClient } from "../../src/generated/prisma/client";
import { APPROVED_PLAN_HASH, REQUIRED_MIGRATIONS, type Tx } from "../../scripts/editorial/apply-core";
import type { Expansion } from "../../scripts/editorial/expansion";
import {
  assertLocalMediaEnv,
  assertLocalObjectUrl,
  createLocalR2Store,
  deterministicMediaId,
  LocalMediaApplyError,
  parseLocalMediaArgs,
  runLocalMediaApply,
  type LocalMediaStore,
} from "../../scripts/editorial/local-media-apply";

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex").toLowerCase();
}

function makeJpeg(seed: number): Buffer {
  // Minimal valid JPEG SOI prefix with unique payload bytes for synthetic hashing.
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("synthetic-jpeg-" + seed)]);
}

function makeSyntheticMediaFixture() {
  const makeSection = (id: string, heading: string) => ({ id, heading, body: "Nội dung mẫu." });
  const makeSiteData = (slug: string, label: string) => ({
    address: "Địa chỉ " + slug,
    introduction: "Giới thiệu " + slug,
    educationalValue: "Giá trị giáo dục\n\nNguồn tham khảo\nhttps://example.org/" + slug,
    article: { sections: [makeSection("00000000-0000-4000-8000-000000000001", "Tiểu sử " + label)], placements: [] },
    milestones: [{ title: "Mốc " + label, dateLabel: "1945", description: "Mô tả [1]", sortOrder: 0 }],
  });

  const sites = Array.from({ length: 6 }, (_, i) => {
    const slug = "new-site-" + (i + 1);
    return { slug, code: "31825", name: "Di tích mới " + (i + 1), data: makeSiteData(slug, String(i + 1)) };
  });

  const updates = Array.from({ length: 3 }, (_, i) => {
    const slug = "base-site-" + (i + 1);
    const base = makeSiteData(slug, "base-" + (i + 1));
    const data = {
      ...base,
      article: {
        sections: [...base.article.sections, makeSection("00000000-0000-4000-8000-00000000001" + i, "Bổ sung")],
        placements: [],
      },
      milestones: [
        ...base.milestones,
        { title: "Mốc mới", dateLabel: "2020", description: "Bổ sung [1]", sortOrder: 1 },
      ],
    };
    return { slug, code: "31825", name: "Di tích gốc " + (i + 1), base, data };
  });

  const original = originals[0];
  const editions = [{
    slug: "llvt-ca-mau",
    title: original.title,
    lead: original.lead + " (cập nhật)",
    sources: original.sources,
    article: { sections: original.article.sections, placements: [] },
    milestones: original.milestones,
  }];

  const photoBuffers = new Map<string, Buffer>();
  const photoSpecs = [
    { slug: "new-site-1", target: "hero" },
    { slug: "new-site-2", target: "hero" },
    { slug: "new-site-3", target: "hero" },
    { slug: "new-site-4", target: "hero" },
    { slug: "new-site-5", target: "gallery" },
    { slug: "new-site-6", target: "gallery" },
    { slug: "new-site-1", target: "gallery" },
    { slug: "llvt-ca-mau", target: "hero" },
  ];

  const photos = photoSpecs.map((spec, idx) => {
    const file = `photo-${idx + 1}.jpg`;
    const path = `photos/${file}`;
    const bytes = makeJpeg(idx + 1);
    photoBuffers.set(path, bytes);
    return {
      slug: spec.slug,
      file,
      path,
      target: spec.target,
      visuallyVerified: true,
      license: "CC BY-SA 4.0",
      caption: "Chú thích " + (idx + 1),
      credit: "Tác giả " + (idx + 1),
      source: "https://example.org/source/" + (idx + 1),
      url: "https://example.org/file/" + (idx + 1),
      sha256: sha256(bytes).toUpperCase(),
      bytes: bytes.length,
      width: 1200,
      height: 800,
    };
  });

  const plan = { sites, updates, editions, photos, hash: APPROVED_PLAN_HASH } as unknown as Expansion;
  return { plan, photoBuffers };
}

function createMockStore() {
  const objects = new Map<string, { bytes: Buffer; mime: string }>();
  let puts = 0;

  const store: LocalMediaStore = {
    async head(key) {
      const obj = objects.get(key);
      return obj ? { bytes: obj.bytes.length, mime: obj.mime } : null;
    },
    async getBytes(key) {
      const obj = objects.get(key);
      return obj ? Buffer.from(obj.bytes) : null;
    },
    async putIfAbsent(key, bytes, mimeType) {
      if (objects.has(key)) return { status: "exists" };
      puts++;
      objects.set(key, { bytes: Buffer.from(bytes), mime: mimeType });
      return { status: "created" };
    },
  };

  return { store, objects, putCount: () => puts };
}

type SyntheticSite = {
  id: string;
  slug: string;
  name: string;
  communeId: string;
  address: string | null;
  introduction: string | null;
  educationalValue: string | null;
  article: unknown;
  deletedAt: Date | null;
  updatedAt: Date;
  milestones: { id: string; siteId: string; title: string; dateLabel: string | null; description: string | null; sortOrder: number }[];
};

type SyntheticEdition = {
  id: string;
  slug: string;
  title: string;
  lead: string;
  sources: string[];
  article: unknown;
  milestones: unknown;
  historicalProfiles: unknown;
  deletedAt: Date | null;
  updatedAt: Date;
  media: unknown[];
};

type SyntheticMediaRow = {
  id: string;
  siteId: string | null;
  traditionId: string | null;
  mediaType: "IMAGE";
  mimeType: string;
  status: string;
  altText: string;
  sizeBytes: bigint;
  displayOrder: number;
  objectKey: string;
  deletionRequestedAt: Date | null;
  objectDeletedAt: Date | null;
};

type SiteSeedMilestone = {
  title: string;
  dateLabel: string | null;
  description: string | null;
  sortOrder: number;
};

type SiteSeedData = {
  address: string | null;
  introduction: string | null;
  educationalValue: string | null;
  article: unknown;
  milestones: SiteSeedMilestone[];
};

function createSyntheticDb(plan: Expansion, opts?: { textApplied?: boolean; failOnAttachSlug?: string }) {
  const areas = validateSnapshot().map((a, idx) => ({
    ...a,
    id: "10000000-0000-4000-8000-" + String(idx + 1).padStart(12, "0"),
  }));
  const wardId = areas.find(a => a.sourceCode === "31825")!.id;

  const textApplied = opts?.textApplied ?? true;
  let sites = new Map<string, SyntheticSite>();
  const seedEntries: { slug: string; name: string; data: SiteSeedData; isNew: boolean }[] = [
    ...plan.sites.map(item => ({ slug: item.slug, name: item.name, data: item.data as SiteSeedData, isNew: true })),
    ...plan.updates.map(item => ({
      slug: item.slug,
      name: item.name,
      data: (textApplied ? item.data : item.base) as SiteSeedData,
      isNew: false,
    })),
  ];
  for (const [i, entry] of seedEntries.entries()) {
    const id = "20000000-0000-4000-8000-" + String(i + 1).padStart(12, "0");
    if (!textApplied && entry.isNew) continue;
    const { data } = entry;
    sites.set(entry.slug, {
      id,
      slug: entry.slug,
      name: entry.name,
      communeId: wardId,
      address: data.address,
      introduction: data.introduction,
      educationalValue: data.educationalValue,
      article: structuredClone(data.article),
      deletedAt: null,
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      milestones: data.milestones.map((m: SiteSeedMilestone, j: number) => ({
        ...m,
        id: "30000000-0000-4000-8000-" + String(i * 10 + j + 1).padStart(12, "0"),
        siteId: id,
      })),
    });
  }

  const ed = plan.editions[0];
  let editions = new Map<string, SyntheticEdition>([
    [ed.slug, {
      id: "40000000-0000-4000-8000-000000000001",
      slug: ed.slug,
      title: ed.title,
      lead: textApplied ? ed.lead : originals[0].lead,
      sources: [...ed.sources],
      article: structuredClone(ed.article),
      milestones: structuredClone(ed.milestones),
      historicalProfiles: [{ name: "Giữ nguyên" }],
      deletedAt: null,
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      media: [],
    }],
  ]);

  let mediaRows = new Map<string, SyntheticMediaRow>();
  let dbWrites = 0;
  let leadershipMutated = false;

  const makeTx = (
    draftSites: Map<string, SyntheticSite>,
    draftEditions: Map<string, SyntheticEdition>,
    draftMedia: Map<string, SyntheticMediaRow>,
  ) => {
    const tx = {
      $executeRaw: vi.fn(async () => 0),
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("current_database()")) return [{ ok: true }];
        if (sql.includes("to_regclass('public._prisma_migrations')")) return [{ exists: true }];
        if (sql.includes('FROM "_prisma_migrations"')) return REQUIRED_MIGRATIONS.map(name => ({ migration_name: name }));
        if (sql.includes("hasTraditionTable")) {
          return [{ hasTraditionTable: true, hasProfilesColumn: true, hasSiteMediaTraditionId: true }];
        }
        if (sql.includes('FROM "Commune"')) return [{ id: wardId }];
        if (sql.includes('FROM "Site" WHERE id =')) {
          const s = [...draftSites.values()][0];
          return s ? [{ communeId: s.communeId, deletedAt: s.deletedAt }] : [];
        }
        if (sql.includes('FROM "TraditionArticle"')) return [{ id: "40000000-0000-4000-8000-000000000001" }];
        return [];
      }),
      commune: { findMany: vi.fn(async () => areas) },
      site: {
        findMany: vi.fn(async ({ where }: { where: { OR: [{ slug: string }, { name: { equals: string } }] } }) => {
          const slug = where.OR[0].slug;
          const name = where.OR[1].name.equals.toLowerCase();
          return [...draftSites.values()].filter(s => s.slug === slug || s.name.toLowerCase() === name);
        }),
        findUnique: vi.fn(async ({ where }: { where: { slug?: string; id?: string } }) => {
          const row = where.slug
            ? draftSites.get(where.slug)
            : [...draftSites.values()].find(s => s.id === where.id);
          return row ? { ...row, commune: { id: wardId, name: "Phường Bạc Liêu", slug: "phuong-bac-lieu" } } : null;
        }),
        findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
          const row = [...draftSites.values()].find(s => s.id === where.id);
          if (!row) throw new Error("Site not found");
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const row = [...draftSites.values()].find(s => s.id === where.id);
          if (!row) throw new Error("Site not found");
          if (opts?.failOnAttachSlug && row.slug === opts.failOnAttachSlug) {
            throw new Error("Simulated attach failure");
          }
          dbWrites++;
          if ("article" in data) row.article = structuredClone(data.article);
          row.updatedAt = new Date(row.updatedAt.getTime() + 1000);
          return row;
        }),
      },
      siteMilestone: {
        findMany: vi.fn(async ({ where }: { where: { siteId: string } }) => {
          const row = [...draftSites.values()].find(s => s.id === where.siteId);
          return row ? row.milestones : [];
        }),
      },
      siteMedia: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => draftMedia.get(where.id) ?? null),
        findFirst: vi.fn(async ({ where }: { where: { objectKey?: string } }) =>
          [...draftMedia.values()].find(m => m.objectKey === where.objectKey) ?? null),
        findMany: vi.fn(async ({ where }: { where: { siteId?: string; traditionId?: string; status?: string; objectDeletedAt?: Date | null } }) =>
          [...draftMedia.values()].filter(m =>
            (where.siteId ? m.siteId === where.siteId : true) &&
            (where.traditionId ? m.traditionId === where.traditionId : true) &&
            (where.status ? m.status === where.status : true) &&
            ("objectDeletedAt" in where ? m.objectDeletedAt === where.objectDeletedAt : true))),
        count: vi.fn(async ({ where }: { where: { siteId?: string; traditionId?: string } }) =>
          [...draftMedia.values()].filter(m =>
            (where.siteId ? m.siteId === where.siteId : m.traditionId === where.traditionId)).length),
        create: vi.fn(async ({ data }: { data: Omit<SyntheticMediaRow, "siteId" | "traditionId" | "deletionRequestedAt" | "objectDeletedAt"> & { siteId?: string | null; traditionId?: string | null } }) => {
          dbWrites++;
          const row: SyntheticMediaRow = {
            ...data,
            siteId: data.siteId ?? null,
            traditionId: data.traditionId ?? null,
            deletionRequestedAt: null,
            objectDeletedAt: null,
          };
          draftMedia.set(row.id, row);
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<SyntheticMediaRow> }) => {
          dbWrites++;
          const row = draftMedia.get(where.id);
          if (!row) throw new Error("Media not found");
          Object.assign(row, data);
          return row;
        }),
      },
      traditionArticle: {
        findUnique: vi.fn(async ({ where }: { where: { slug?: string; id?: string } }) => {
          const row = where.slug
            ? draftEditions.get(where.slug)
            : [...draftEditions.values()].find(e => e.id === where.id);
          if (!row) return null;
          const media = [...draftMedia.values()].filter(m => m.traditionId === row.id);
          return { ...row, media };
        }),
        findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
          const row = [...draftEditions.values()].find(e => e.id === where.id);
          if (!row) throw new Error("Edition not found");
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          dbWrites++;
          if ("historicalProfiles" in data) leadershipMutated = true;
          const row = [...draftEditions.values()].find(e => e.id === where.id);
          if (!row) throw new Error("Edition not found");
          row.article = structuredClone(data.article);
          row.updatedAt = new Date(row.updatedAt.getTime() + 1000);
          const media = [...draftMedia.values()].filter(m => m.traditionId === row.id);
          return { ...row, media };
        }),
      },
    };
    return tx as unknown as Tx;
  };

  const db = {
    $transaction: vi.fn(async <T>(fn: (tx: Tx) => Promise<T>) => {
      const draftSites = structuredClone(sites);
      const draftEditions = structuredClone(editions);
      const draftMedia = structuredClone(mediaRows);
      const res = await fn(makeTx(draftSites, draftEditions, draftMedia));
      sites = draftSites;
      editions = draftEditions;
      mediaRows = draftMedia;
      return res;
    }),
    $disconnect: vi.fn(async () => {}),
  } as unknown as PrismaClient;

  return {
    db,
    sitesRef: () => sites,
    mediaRowsRef: () => mediaRows,
    mediaCount: () => mediaRows.size,
    dbWrites: () => dbWrites,
    leadershipMutated: () => leadershipMutated,
  };
}

function stubLocalEnv() {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("NEXT_PUBLIC_LOCAL_R2", "1");
  vi.stubEnv("R2_ACCOUNT_ID", "");
  vi.stubEnv("R2_BUCKET", "");
  vi.stubEnv("R2_ACCESS_KEY_ID", "");
  vi.stubEnv("R2_SECRET_ACCESS_KEY", "");
  vi.stubEnv("MEDIA_DELIVERY_ORIGIN", "");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("local-media-apply guards & URL rejection", () => {
  test("parses default dry-run and rejects bypass or incomplete apply", () => {
    expect(parseLocalMediaArgs(["--review", "D:/reviewed"]).mode).toBe("dry-run");
    expect(() => parseLocalMediaArgs(["--review", "x", "--target", "other"])).toThrow(LocalMediaApplyError);
    expect(() => parseLocalMediaArgs(["--review", "x", "--apply"])).toThrow("plan-hash");
    expect(() => parseLocalMediaArgs([
      "--review", "x", "--apply", "--plan-hash", APPROVED_PLAN_HASH,
      "--backup-manifest", "m.json", "--confirm-local-apply", "wrong",
    ])).toThrow("confirm-local-apply");
  });

  test("rejects non-development env, missing local flag and any R2 cloud credentials", () => {
    stubLocalEnv();
    expect(() => assertLocalMediaEnv()).not.toThrow();

    vi.stubEnv("NODE_ENV", "production");
    expect(() => assertLocalMediaEnv()).toThrow("development");

    stubLocalEnv();
    vi.stubEnv("NEXT_PUBLIC_LOCAL_R2", "0");
    expect(() => assertLocalMediaEnv()).toThrow("NEXT_PUBLIC_LOCAL_R2=1");

    stubLocalEnv();
    vi.stubEnv("R2_ACCOUNT_ID", "abc");
    expect(() => assertLocalMediaEnv()).toThrow("R2_ACCOUNT_ID");

    stubLocalEnv();
    vi.stubEnv("MEDIA_DELIVERY_ORIGIN", "https://cdn.example.com");
    expect(() => assertLocalMediaEnv()).toThrow("MEDIA_DELIVERY_ORIGIN");
  });

  test("rejects external URLs, redirects and wrong bucket paths", async () => {
    const key = "media/" + deterministicMediaId(APPROVED_PLAN_HASH, "new-site-1", "hero", "a".repeat(64));
    expect(() => assertLocalObjectUrl("http://127.0.0.1:8787/cdn-cgi/local/r2/public/ca-mau-demo/" + key, key, "public"))
      .not.toThrow();
    expect(() => assertLocalObjectUrl("https://evil.example.com/" + key, key, "public")).toThrow();
    expect(() => assertLocalObjectUrl("http://127.0.0.1:9999/cdn-cgi/local/r2/public/ca-mau-demo/" + key, key, "public"))
      .toThrow();
    expect(() => assertLocalObjectUrl("http://127.0.0.1:8787/cdn-cgi/local/r2/public/other/" + key, key, "public"))
      .toThrow();

    stubLocalEnv();
    const fetchMock = vi.fn(async () => new Response(new Uint8Array(), { status: 200 }));
    const store = createLocalR2Store(fetchMock as unknown as typeof fetch);
    await store.getBytes(key);
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ redirect: "error" }));
  });
});

describe("runLocalMediaApply (mock store + synthetic DB)", () => {
  test("dry-run performs zero DB or storage writes and requires completed text phase", async () => {
    stubLocalEnv();
    const { plan, photoBuffers } = makeSyntheticMediaFixture();
    const storeMock = createMockStore();

    const incompleteDb = createSyntheticDb(plan, { textApplied: false });
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => incompleteDb.db,
        createStore: () => storeMock.store,
      },
    )).rejects.toThrow("Phase nội dung");

    const dbMock = createSyntheticDb(plan);
    const dry = await runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => dbMock.db,
        createStore: () => storeMock.store,
      },
    );
    expect(dry.counts).toEqual({ total: 8, skipped: 0, uploaded: 0, attached: 0 });
    expect(dry.actions.every(a => a.action === "WOULD_UPLOAD_AND_ATTACH")).toBe(true);
    expect(storeMock.putCount()).toBe(0);
    expect(dbMock.dbWrites()).toBe(0);
  });

  test("apply uploads 8 images deterministically, preserves leadership profiles and is idempotent", async () => {
    stubLocalEnv();
    const { plan, photoBuffers } = makeSyntheticMediaFixture();
    const storeMock = createMockStore();
    const dbMock = createSyntheticDb(plan);
    const verifyBackup = vi.fn(() => ({
      database: "ca_mau_a03_dev",
      dumpBytes: 100,
      dumpSha256: "a".repeat(64),
      mediaFileCount: 1,
      mediaTotalBytes: 20,
    }));

    const first = await runLocalMediaApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: "manifest.json",
        confirmation: "ca_mau_a03_dev",
      },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        verifyBackup,
        connect: () => dbMock.db,
        createStore: () => storeMock.store,
      },
    );
    expect(first.counts).toEqual({ total: 8, skipped: 0, uploaded: 8, attached: 8 });
    expect(storeMock.putCount()).toBe(8);
    expect(dbMock.mediaCount()).toBe(8);
    expect(dbMock.leadershipMutated()).toBe(false);

    const second = await runLocalMediaApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: "manifest.json",
        confirmation: "ca_mau_a03_dev",
      },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        verifyBackup,
        connect: () => dbMock.db,
        createStore: () => storeMock.store,
      },
    );
    expect(second.counts).toEqual({ total: 8, skipped: 8, uploaded: 0, attached: 0 });
    expect(storeMock.putCount()).toBe(8);
  });

  test("fails closed on hash mismatch, storage collision, hero collision and reports resume hint on DB failure", async () => {
    stubLocalEnv();
    const { plan, photoBuffers } = makeSyntheticMediaFixture();
    const verifyBackup = vi.fn(() => ({
      database: "ca_mau_a03_dev",
      dumpBytes: 100,
      dumpSha256: "a".repeat(64),
      mediaFileCount: 1,
      mediaTotalBytes: 20,
    }));

    // Local file hash mismatch (EXACT same byte length, different bytes)
    const badStore = createMockStore();
    const badDb = createSyntheticDb(plan);
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => {
          const sameLen = Buffer.from(photoBuffers.get(rel)!);
          sameLen[sameLen.length - 1] ^= 0xff;
          return sameLen;
        },
        connect: () => badDb.db,
        createStore: () => badStore.store,
      },
    )).rejects.toThrow("SHA-256");

    // Local file size mismatch
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: () => makeJpeg(999999),
        connect: () => createSyntheticDb(plan).db,
        createStore: () => createMockStore().store,
      },
    )).rejects.toThrow("Kích thước");

    // Missing HEAD MIME / size must fail closed
    const badHeadStore = createMockStore();
    badHeadStore.store.head = async () => ({ bytes: undefined, mime: "image/jpeg" });
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => createSyntheticDb(plan).db,
        createStore: () => badHeadStore.store,
      },
    )).rejects.toThrow("kích thước");

    // Existing object collision (different bytes at deterministic key)
    const p0 = plan.photos[0];
    const id0 = deterministicMediaId(plan.hash, p0.slug, p0.target, p0.sha256);
    const key0 = "media/" + id0;
    const collideStore = createMockStore();
    collideStore.objects.set(key0, { bytes: makeJpeg(777), mime: "image/jpeg" });
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => createSyntheticDb(plan).db,
        createStore: () => collideStore.store,
      },
    )).rejects.toThrow("Xung đột");

    // Hero collision: seed matching READY IMAGE row so text gate passes and hero guard triggers.
    const heroDb = createSyntheticDb(plan);
    const site1 = heroDb.sitesRef().get("new-site-1")!;
    const existingHeroId = "99999999-0000-4000-8000-000000000001";
    heroDb.mediaRowsRef().set(existingHeroId, {
      id: existingHeroId,
      siteId: site1.id,
      traditionId: null,
      mediaType: "IMAGE",
      mimeType: "image/jpeg",
      status: "READY",
      altText: "Cũ",
      sizeBytes: BigInt(123),
      displayOrder: 0,
      objectKey: "media/" + existingHeroId,
      deletionRequestedAt: null,
      objectDeletedAt: null,
    });
    (site1.article as { placements: unknown[] }).placements.push({
      mediaId: existingHeroId,
      target: "hero",
      caption: "Cũ",
      credit: "",
      source: "",
    });
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => heroDb.db,
        createStore: () => createMockStore().store,
      },
    )).rejects.toThrow("hero");

    // DB attach failure after PUT leaves deterministic object and reports resume guidance (sanitized)
    const failStore = createMockStore();
    const failDb = createSyntheticDb(plan, { failOnAttachSlug: "new-site-1" });
    await expect(runLocalMediaApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: "manifest.json",
        confirmation: "ca_mau_a03_dev",
      },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        verifyBackup,
        connect: () => failDb.db,
        createStore: () => failStore.store,
      },
    )).rejects.toThrow("Lỗi giao dịch DB khi gắn media");
    expect(failStore.objects.has(key0)).toBe(true);
    expect(failDb.mediaCount()).toBe(0);

    // Deterministic orphan resume: object exists with valid SHA-256, no DB row -> attaches without re-PUT
    const resumeDb = createSyntheticDb(plan);
    const resumeDry = await runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => resumeDb.db,
        createStore: () => failStore.store,
      },
    );
    expect(resumeDry.actions[0].action).toBe("WOULD_ATTACH_EXISTING");
    const putsBeforeResume = failStore.putCount();
    const resumed = await runLocalMediaApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: "manifest.json",
        confirmation: "ca_mau_a03_dev",
      },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        verifyBackup,
        connect: () => resumeDb.db,
        createStore: () => failStore.store,
      },
    );
    expect(resumed.actions[0].action).toBe("ATTACHED_EXISTING");
    expect(resumed.counts).toEqual({ total: 8, skipped: 0, uploaded: 7, attached: 8 });
    expect(failStore.putCount()).toBe(putsBeforeResume + 7);
  });

  test("rejects non-READY, deletionRequestedAt and READY-without-placement rows and disconnects if createStore throws", async () => {
    stubLocalEnv();
    const { plan, photoBuffers } = makeSyntheticMediaFixture();
    const p0 = plan.photos[0];
    const id0 = deterministicMediaId(plan.hash, p0.slug, p0.target, p0.sha256);
    const key0 = "media/" + id0;

    for (const badState of [
      { status: "FAILED", deletionRequestedAt: null },
      { status: "DELETING", deletionRequestedAt: new Date() },
      { status: "READY", deletionRequestedAt: new Date() },
      { status: "READY", deletionRequestedAt: null }, // READY without placement (user detached)
    ]) {
      const dbMock = createSyntheticDb(plan);
      const site1 = dbMock.sitesRef().get("new-site-1")!;
      dbMock.mediaRowsRef().set(id0, {
        id: id0,
        siteId: site1.id,
        traditionId: null,
        mediaType: "IMAGE",
        mimeType: "image/jpeg",
        status: badState.status,
        altText: p0.caption,
        sizeBytes: BigInt(p0.bytes),
        displayOrder: 0,
        objectKey: key0,
        deletionRequestedAt: badState.deletionRequestedAt,
        objectDeletedAt: null,
      });
      await expect(runLocalMediaApply(
        { mode: "dry-run", reviewRoot: "unused" },
        {
          loadPlan: () => plan,
          readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
          connect: () => dbMock.db,
          createStore: () => createMockStore().store,
        },
      )).rejects.toThrow("Xung đột");
    }

    const dbMock = createSyntheticDb(plan);
    const disconnectSpy = vi.spyOn(dbMock.db, "$disconnect");
    await expect(runLocalMediaApply(
      { mode: "dry-run", reviewRoot: "unused" },
      {
        loadPlan: () => plan,
        readLocalPhoto: (_, rel) => photoBuffers.get(rel)!,
        connect: () => dbMock.db,
        createStore: () => { throw new Error("store init boom"); },
      },
    )).rejects.toThrow("store init boom");
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
