import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { validateSnapshot } from "../../src/modules/communes/boundary-validation";
import { originals } from "../../src/modules/traditions/content";
import type { PrismaClient } from "../../src/generated/prisma/client";
import {
  APPROVED_PLAN_HASH,
  applyPlanCore,
  REQUIRED_MIGRATIONS,
  type Tx,
} from "../../scripts/editorial/apply-core";
import {
  BackupManifestError,
  verifyBackupManifest,
} from "../../scripts/editorial/backup-manifest";
import {
  LocalApplyError,
  parseLocalApplyArgs,
  runLocalApply,
} from "../../scripts/editorial/local-apply";
import type { Expansion } from "../../scripts/editorial/expansion";

const TEMP_PREFIX = "a12-local-apply-";
const tempDirs: string[] = [];

function makeTempDir(prefix = TEMP_PREFIX) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function safeRemoveTempDir(dir: string) {
  const baseReal = realpathSync(tmpdir());
  const target = resolve(dir);
  const targetReal = realpathSync(target);
  if (!targetReal.startsWith(baseReal + sep) || !basename(targetReal).startsWith(TEMP_PREFIX)) {
    throw new Error("Từ chối dọn thư mục ngoài phạm vi mkdtemp.");
  }
  rmSync(targetReal, { recursive: true, force: true });
}

function sha256(bytes: Buffer | string) {
  return createHash("sha256").update(bytes).digest("hex");
}

function createValidBackupFixture(opts?: {
  database?: string;
  archiveListVerified?: boolean;
  stableSnapshotVerified?: boolean;
  dumpBytesOverride?: number;
  dumpShaOverride?: string;
  mediaSizeOverride?: number;
  mediaShaOverride?: string;
  dumpFile?: string;
  mediaPath?: string;
  extraMediaFile?: boolean;
  duplicateMediaEntry?: boolean;
  ageMs?: number;
}) {
  const root = makeTempDir();
  const dumpRel = opts?.dumpFile ?? "db.dump";
  const mediaRel = opts?.mediaPath ?? "media";
  const dumpContent = Buffer.from("synthetic-dump-data");
  const mediaFileContent = Buffer.from("synthetic-media-bytes");

  const mediaDir = join(root, "media");
  mkdirSync(mediaDir, { recursive: true });
  const dumpFull = join(root, "db.dump");
  writeFileSync(dumpFull, dumpContent);
  writeFileSync(join(mediaDir, "sample.jpg"), mediaFileContent);
  if (opts?.extraMediaFile) {
    writeFileSync(join(mediaDir, "unexpected.jpg"), Buffer.from("extra"));
  }

  const fileEntry = {
    file: "sample.jpg",
    size: opts?.mediaSizeOverride ?? mediaFileContent.length,
    sha256: opts?.mediaShaOverride ?? sha256(mediaFileContent),
  };

  const manifest = {
    database: opts?.database ?? "ca_mau_a03_dev",
    dump: {
      file: dumpRel,
      bytes: opts?.dumpBytesOverride ?? dumpContent.length,
      sha256: opts?.dumpShaOverride ?? sha256(dumpContent),
      archiveListVerified: opts?.archiveListVerified ?? true,
    },
    media: {
      path: mediaRel,
      stableSnapshotVerified: opts?.stableSnapshotVerified ?? true,
      files: opts?.duplicateMediaEntry ? [fileEntry, fileEntry] : [fileEntry],
    },
  };

  const manifestPath = join(root, "backup-manifest.json");
  writeFileSync(manifestPath, JSON.stringify(manifest));

  if (opts?.ageMs !== undefined) {
    const t = new Date(Date.now() - opts.ageMs);
    utimesSync(manifestPath, t, t);
    utimesSync(dumpFull, t, t);
    utimesSync(mediaDir, t, t);
  }

  return { root, manifestPath, dumpFull, mediaDir };
}

function makeSyntheticPlan(hash = APPROVED_PLAN_HASH): Expansion {
  const makeSection = (id: string, heading: string) => ({ id, heading, body: "Nội dung mẫu." });
  const makeSiteData = (slug: string, label: string) => ({
    address: "Địa chỉ mẫu " + slug,
    introduction: "Giới thiệu mẫu " + slug,
    educationalValue: "Giá trị giáo dục mẫu\n\nNguồn tham khảo\nhttps://example.org/" + slug,
    article: { sections: [makeSection("00000000-0000-4000-8000-000000000001", "Tiểu sử " + label)], placements: [] },
    milestones: [{ title: "Mốc " + label, dateLabel: "1945", description: "Mô tả [1]", sortOrder: 0 }],
  });

  const sites = Array.from({ length: 6 }, (_, i) => {
    const slug = "new-site-" + (i + 1);
    return {
      slug,
      code: "31825",
      name: "Di tích mới " + (i + 1),
      data: makeSiteData(slug, String(i + 1)),
    };
  });

  const updates = Array.from({ length: 3 }, (_, i) => {
    const slug = "base-site-" + (i + 1);
    const base = makeSiteData(slug, "base-" + (i + 1));
    const data = {
      ...base,
      article: {
        sections: [
          ...base.article.sections,
          makeSection("00000000-0000-4000-8000-00000000001" + i, "Bổ sung " + (i + 1)),
        ],
        placements: [],
      },
      milestones: [
        ...base.milestones,
        { title: "Mốc mới " + (i + 1), dateLabel: "2020", description: "Bổ sung [1]", sortOrder: 1 },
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

  return { sites, updates, editions, photos: [], hash } as unknown as Expansion;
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
  media: never[];
};

function createSyntheticDb(opts: {
  plan: Expansion;
  guardOk?: boolean;
  appliedMigrations?: readonly string[];
  hasSchemaColumns?: boolean;
  corruptBase?: boolean;
  corruptEdition?: boolean;
}) {
  const areas = validateSnapshot().map((a, idx) => ({
    ...a,
    id: "10000000-0000-4000-8000-" + String(idx + 1).padStart(12, "0"),
  }));
  const wardId = areas.find(a => a.sourceCode === "31825")!.id;

  const initialSites = new Map<string, SyntheticSite>();
  for (const [i, u] of opts.plan.updates.entries()) {
    const id = "20000000-0000-4000-8000-" + String(i + 1).padStart(12, "0");
    const mId = "30000000-0000-4000-8000-" + String(i + 1).padStart(12, "0");
    initialSites.set(u.slug, {
      id,
      slug: u.slug,
      name: u.name,
      communeId: wardId,
      address: u.base.address,
      introduction: opts.corruptBase && i === 0 ? "Đã bị sửa" : u.base.introduction,
      educationalValue: u.base.educationalValue,
      article: structuredClone(u.base.article),
      deletedAt: null,
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      milestones: u.base.milestones.map((m, j) => ({
        ...m,
        id: j === 0 ? mId : "30000000-0000-4000-8000-" + String(100 + i * 10 + j).padStart(12, "0"),
        siteId: id,
      })),
    });
  }

  const original = originals[0];
  const initialEditions = new Map<string, SyntheticEdition>([
    ["llvt-ca-mau", {
      id: "40000000-0000-4000-8000-000000000001",
      slug: original.slug,
      title: original.title,
      lead: opts.corruptEdition ? "Đã bị biên tập" : original.lead,
      sources: [...original.sources],
      article: structuredClone(original.article),
      milestones: structuredClone(original.milestones),
      historicalProfiles: [{ name: "Giữ nguyên" }],
      deletedAt: null,
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      media: [],
    }],
  ]);

  let sites = structuredClone(initialSites);
  let editions = structuredClone(initialEditions);
  let readOnlyCalled = false;
  let writeCount = 0;
  let disconnected = false;
  let leadershipMutated = false;

  const makeTx = (draftSites: Map<string, SyntheticSite>, draftEditions: Map<string, SyntheticEdition>) => {
    const tx = {
      $executeRaw: vi.fn(async (strings: TemplateStringsArray) => {
        if (strings.join("").includes("SET TRANSACTION READ ONLY")) {
          readOnlyCalled = true;
        }
        return 0;
      }),
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("current_database()")) {
          return [{ ok: opts.guardOk ?? true }];
        }
        if (sql.includes("to_regclass('public._prisma_migrations')")) {
          return [{ exists: true }];
        }
        if (sql.includes('FROM "_prisma_migrations"')) {
          return (opts.appliedMigrations ?? REQUIRED_MIGRATIONS).map(name => ({ migration_name: name }));
        }
        if (sql.includes("hasTraditionTable")) {
          const ok = opts.hasSchemaColumns ?? true;
          return [{ hasTraditionTable: ok, hasProfilesColumn: ok, hasSiteMediaTraditionId: ok }];
        }
        if (sql.includes('FROM "Commune"')) {
          return [{ id: wardId }];
        }
        if (sql.includes('FROM "Site" WHERE id =')) {
          const row = [...draftSites.values()].find(s => s.deletedAt === null);
          return row ? [{ communeId: row.communeId, deletedAt: row.deletedAt }] : [];
        }
        if (sql.includes('FROM "TraditionArticle"')) {
          return [{ id: "40000000-0000-4000-8000-000000000001" }];
        }
        return [];
      }),
      commune: {
        findMany: vi.fn(async () => areas),
      },
      site: {
        findMany: vi.fn(async ({ where }: { where: { OR: [{ slug: string }, { name: { equals: string } }] } }) => {
          const slug = where.OR[0].slug;
          const name = where.OR[1].name.equals.toLowerCase();
          return [...draftSites.values()].filter(s => s.slug === slug || s.name.toLowerCase() === name);
        }),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          const row = [...draftSites.values()].find(s => s.id === where.id);
          return row ? { ...row, commune: { id: wardId, name: "Phường Bạc Liêu", slug: "phuong-bac-lieu" } } : null;
        }),
        findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
          const row = [...draftSites.values()].find(s => s.id === where.id);
          if (!row) throw new Error("Site not found");
          return row;
        }),
        createMany: vi.fn(async ({ data }: { data: { id: string; slug: string; name: string; communeId: string; address?: string | null; introduction?: string | null; educationalValue?: string | null; article?: unknown }[] }) => {
          writeCount++;
          const d = data[0];
          if (draftSites.has(d.slug)) return { count: 0 };
          draftSites.set(d.slug, {
            id: d.id,
            slug: d.slug,
            name: d.name,
            communeId: d.communeId,
            address: d.address ?? null,
            introduction: d.introduction ?? null,
            educationalValue: d.educationalValue ?? null,
            article: d.article ? structuredClone(d.article) : null,
            deletedAt: null,
            updatedAt: new Date(),
            milestones: [],
          });
          return { count: 1 };
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          writeCount++;
          const row = [...draftSites.values()].find(s => s.id === where.id);
          if (!row) throw new Error("Site not found");
          Object.assign(row, {
            ...("address" in data ? { address: data.address } : {}),
            ...("introduction" in data ? { introduction: data.introduction } : {}),
            ...("educationalValue" in data ? { educationalValue: data.educationalValue } : {}),
            ...("article" in data ? { article: structuredClone(data.article) } : {}),
            updatedAt: new Date(),
          });
          return row;
        }),
      },
      siteMilestone: {
        findMany: vi.fn(async ({ where }: { where: { siteId: string } }) => {
          const row = [...draftSites.values()].find(s => s.id === where.siteId);
          return row ? row.milestones : [];
        }),
        count: vi.fn(async ({ where }: { where: { siteId: string; id: { in: string[] } } }) => {
          const row = [...draftSites.values()].find(s => s.id === where.siteId);
          if (!row) return 0;
          return where.id.in.filter(id => row.milestones.some(m => m.id === id)).length;
        }),
        deleteMany: vi.fn(async ({ where }: { where: { siteId: string } }) => {
          writeCount++;
          const row = [...draftSites.values()].find(s => s.id === where.siteId);
          const count = row ? row.milestones.length : 0;
          if (row) row.milestones = [];
          return { count };
        }),
        createMany: vi.fn(async ({ data }: { data: { id?: string; siteId: string; title: string; dateLabel: string | null; description: string | null; sortOrder: number }[] }) => {
          writeCount++;
          const siteId = data[0]?.siteId;
          const row = [...draftSites.values()].find(s => s.id === siteId);
          if (row) {
            row.milestones.push(...data.map((m, i) => ({
              ...m,
              id: m.id ?? "90000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
            })));
          }
          return { count: data.length };
        }),
      },
      siteMedia: {
        findMany: vi.fn(async () => []),
      },
      traditionArticle: {
        findUnique: vi.fn(async ({ where }: { where: { slug?: string; id?: string } }) => {
          if (where.slug) return draftEditions.get(where.slug) ?? null;
          return [...draftEditions.values()].find(e => e.id === where.id) ?? null;
        }),
        findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
          const row = [...draftEditions.values()].find(e => e.id === where.id);
          if (!row) throw new Error("Edition not found");
          return row;
        }),
        update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          writeCount++;
          if ("historicalProfiles" in data) leadershipMutated = true;
          const row = [...draftEditions.values()].find(e => e.id === where.id);
          if (!row) throw new Error("Edition not found");
          Object.assign(row, {
            title: data.title,
            lead: data.lead,
            sources: data.sources,
            article: structuredClone(data.article),
            milestones: structuredClone(data.milestones),
            updatedAt: new Date(row.updatedAt.getTime() + 1000),
          });
          return row;
        }),
      },
    };
    return tx as unknown as Tx;
  };

  const db = {
    $transaction: vi.fn(async <T>(fn: (tx: Tx) => Promise<T>) => {
      const draftSites = structuredClone(sites);
      const draftEditions = structuredClone(editions);
      const res = await fn(makeTx(draftSites, draftEditions));
      // Commit only when fn resolves (simulates Serializable rollback on throw).
      sites = draftSites;
      editions = draftEditions;
      return res;
    }),
    $disconnect: vi.fn(async () => {
      disconnected = true;
    }),
  } as unknown as PrismaClient;

  return {
    db,
    state: () => ({
      sitesCount: sites.size,
      readOnlyCalled,
      writeCount,
      disconnected,
      leadershipMutated,
      profiles: editions.get("llvt-ca-mau")?.historicalProfiles,
    }),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  while (tempDirs.length) {
    safeRemoveTempDir(tempDirs.pop()!);
  }
});

describe("parseLocalApplyArgs", () => {
  test("defaults to read-only dry-run", () => {
    expect(parseLocalApplyArgs(["--review", "D:/reviewed"])).toEqual({
      mode: "dry-run",
      reviewRoot: "D:/reviewed",
      planHash: undefined,
      backupManifest: undefined,
    });
  });

  test("rejects arbitrary target bypass and incomplete apply flags", () => {
    expect(() => parseLocalApplyArgs(["--review", "x", "--target", "other_db"])).toThrow(LocalApplyError);
    expect(() => parseLocalApplyArgs(["--review", "x", "--db", "ca_mau_a03_dev"])).toThrow(LocalApplyError);
    expect(() => parseLocalApplyArgs(["--review", "x", "--dry-run", "--apply"])).toThrow(LocalApplyError);
    expect(() => parseLocalApplyArgs(["--review", "x", "--apply"])).toThrow("plan-hash");
    expect(() => parseLocalApplyArgs([
      "--review", "x", "--apply", "--plan-hash", "0".repeat(64),
    ])).toThrow("không khớp bản duyệt");
    expect(() => parseLocalApplyArgs([
      "--review", "x", "--apply", "--plan-hash", APPROVED_PLAN_HASH,
    ])).toThrow("backup-manifest");
    expect(() => parseLocalApplyArgs([
      "--review", "x", "--apply", "--plan-hash", APPROVED_PLAN_HASH,
      "--backup-manifest", "manifest.json",
    ])).toThrow("confirm-local-apply");
    expect(() => parseLocalApplyArgs([
      "--review", "x", "--apply", "--plan-hash", APPROVED_PLAN_HASH,
      "--backup-manifest", "manifest.json", "--confirm-local-apply", "ca_mau_a04_test",
    ])).toThrow("confirm-local-apply");
  });

  test("accepts explicit apply with pinned plan hash, manifest and exact confirmation", () => {
    expect(parseLocalApplyArgs([
      "--review", "D:/reviewed",
      "--apply",
      "--plan-hash", APPROVED_PLAN_HASH,
      "--backup-manifest", "D:/backup/manifest.json",
      "--confirm-local-apply", "ca_mau_a03_dev",
    ])).toEqual({
      mode: "apply",
      reviewRoot: "D:/reviewed",
      planHash: APPROVED_PLAN_HASH,
      backupManifest: "D:/backup/manifest.json",
      confirmation: "ca_mau_a03_dev",
    });
  });
});

describe("verifyBackupManifest", () => {
  test("accepts a valid fresh backup manifest with matching dump and media snapshot", () => {
    const fx = createValidBackupFixture();
    const summary = verifyBackupManifest(fx.manifestPath);
    expect(summary.database).toBe("ca_mau_a03_dev");
    expect(summary.mediaFileCount).toBe(1);
    expect(summary.dumpBytes).toBeGreaterThan(0);
  });

  test("rejects wrong database, unverified flags, wrong hashes/sizes, duplicates and extra files", () => {
    expect(() => verifyBackupManifest(createValidBackupFixture({ database: "ca_mau_a04_test" }).manifestPath))
      .toThrow(BackupManifestError);
    expect(() => verifyBackupManifest(createValidBackupFixture({ archiveListVerified: false }).manifestPath))
      .toThrow("archiveListVerified");
    expect(() => verifyBackupManifest(createValidBackupFixture({ stableSnapshotVerified: false }).manifestPath))
      .toThrow("stableSnapshotVerified");
    expect(() => verifyBackupManifest(createValidBackupFixture({ dumpBytesOverride: 999 }).manifestPath))
      .toThrow("Kích thước");
    expect(() => verifyBackupManifest(createValidBackupFixture({ dumpShaOverride: "a".repeat(64) }).manifestPath))
      .toThrow("SHA-256");
    expect(() => verifyBackupManifest(createValidBackupFixture({ mediaSizeOverride: 1 }).manifestPath))
      .toThrow("Kích thước");
    expect(() => verifyBackupManifest(createValidBackupFixture({ mediaShaOverride: "b".repeat(64) }).manifestPath))
      .toThrow("SHA-256");
    expect(() => verifyBackupManifest(createValidBackupFixture({ duplicateMediaEntry: true }).manifestPath))
      .toThrow("Trùng tệp");
    expect(() => verifyBackupManifest(createValidBackupFixture({ extraMediaFile: true }).manifestPath))
      .toThrow("Danh sách tệp");
  });

  test("rejects path traversal, ADS/colon, trailing dot-space, symlinks and stale/future timestamps", () => {
    expect(() => verifyBackupManifest(createValidBackupFixture({ dumpFile: "../secret.dump" }).manifestPath))
      .toThrow("path traversal");
    expect(() => verifyBackupManifest(createValidBackupFixture({ dumpFile: "db.dump:stream" }).manifestPath))
      .toThrow("ADS");
    expect(() => verifyBackupManifest(createValidBackupFixture({ dumpFile: "db.dump." }).manifestPath))
      .toThrow("phân đoạn");
    expect(() => verifyBackupManifest(createValidBackupFixture({ dumpFile: "db.dump " }).manifestPath))
      .toThrow("phân đoạn");
    expect(() => verifyBackupManifest(createValidBackupFixture({ mediaPath: "/abs/media" }).manifestPath))
      .toThrow("tuyệt đối");
    expect(() => verifyBackupManifest(createValidBackupFixture({ ageMs: 48 * 60 * 60 * 1000 }).manifestPath))
      .toThrow("quá hạn");
    expect(() => verifyBackupManifest(createValidBackupFixture({ ageMs: -60 * 60 * 1000 }).manifestPath))
      .toThrow("tương lai");

    const fx = createValidBackupFixture();
    const linkPath = join(fx.root, "manifest-link.json");
    let symlinkCreated = false;
    try {
      symlinkSync(fx.manifestPath, linkPath);
      symlinkCreated = true;
    } catch {
      // On Windows without symlink privileges, skip only symlink creation.
    }
    if (symlinkCreated) {
      expect(() => verifyBackupManifest(linkPath)).toThrow("symlink");
    }
  });
});

describe("runLocalApply (synthetic DB)", () => {
  test("rejects production environment, missing runtime apply planHash and mismatched plan hash before connecting", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const connect = vi.fn();
    await expect(runLocalApply(
      { mode: "dry-run", reviewRoot: "unused" },
      { loadPlan: () => makeSyntheticPlan(), connect },
    )).rejects.toThrow("production");
    expect(connect).not.toHaveBeenCalled();

    vi.stubEnv("NODE_ENV", "test");
    await expect(runLocalApply(
      { mode: "dry-run", reviewRoot: "unused" },
      { loadPlan: () => makeSyntheticPlan("f".repeat(64)), connect },
    )).rejects.toThrow("Plan hash");
    expect(connect).not.toHaveBeenCalled();

    await expect(runLocalApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: undefined as unknown as string,
        backupManifest: "unused.json",
        confirmation: "ca_mau_a03_dev",
      },
      { loadPlan: () => makeSyntheticPlan(), connect },
    )).rejects.toThrow("planHash");
    expect(connect).not.toHaveBeenCalled();
  });

  test("rejects wrong DB target guard and missing migrations", async () => {
    const plan = makeSyntheticPlan();
    const wrongTarget = createSyntheticDb({ plan, guardOk: false });
    await expect(runLocalApply(
      { mode: "dry-run", reviewRoot: "unused" },
      { loadPlan: () => plan, connect: () => wrongTarget.db },
    )).rejects.toThrow("Sai máy chủ");
    expect(wrongTarget.state().disconnected).toBe(true);

    const missingMigrations = createSyntheticDb({
      plan,
      appliedMigrations: [REQUIRED_MIGRATIONS[0], REQUIRED_MIGRATIONS[1]],
    });
    await expect(runLocalApply(
      { mode: "dry-run", reviewRoot: "unused" },
      { loadPlan: () => plan, connect: () => missingMigrations.db },
    )).rejects.toThrow("20261225000200_traditions, 20261225000300_historical_profiles");
    expect(missingMigrations.state().disconnected).toBe(true);
  });

  test("dry-run is strictly read-only and returns exact prospect counts", async () => {
    const plan = makeSyntheticPlan();
    const mock = createSyntheticDb({ plan });
    const res = await runLocalApply(
      { mode: "dry-run", reviewRoot: "unused" },
      { loadPlan: () => plan, connect: () => mock.db },
    );
    expect(res.output.result).toEqual({ created: 6, supplemented: 3, editions: 1, skipped: 0 });
    expect(mock.state().readOnlyCalled).toBe(true);
    expect(mock.state().writeCount).toBe(0);
    expect(mock.state().sitesCount).toBe(3);
  });

  test("apply is idempotent, preserves leadership profiles, and rolls back on conflicts", async () => {
    const plan = makeSyntheticPlan();
    const fx = createValidBackupFixture();
    const mock = createSyntheticDb({ plan });

    const first = await runLocalApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: fx.manifestPath,
        confirmation: "ca_mau_a03_dev",
      },
      { loadPlan: () => plan, connect: () => mock.db },
    );
    expect(first.output.result).toEqual({ created: 6, supplemented: 3, editions: 1, skipped: 0 });
    expect(mock.state().sitesCount).toBe(9);
    expect(mock.state().leadershipMutated).toBe(false);
    expect(mock.state().profiles).toEqual([{ name: "Giữ nguyên" }]);

    const second = await runLocalApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: fx.manifestPath,
        confirmation: "ca_mau_a03_dev",
      },
      { loadPlan: () => plan, connect: () => mock.db },
    );
    expect(second.output.result).toEqual({ created: 0, supplemented: 0, editions: 0, skipped: 10 });

    const conflict = createSyntheticDb({ plan, corruptBase: true });
    await expect(runLocalApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: fx.manifestPath,
        confirmation: "ca_mau_a03_dev",
      },
      { loadPlan: () => plan, connect: () => conflict.db },
    )).rejects.toThrow("Nội dung khác bản duyệt");
    expect(conflict.state().sitesCount).toBe(3);

    const editedEdition = createSyntheticDb({ plan, corruptEdition: true });
    await expect(runLocalApply(
      {
        mode: "apply",
        reviewRoot: "unused",
        planHash: APPROVED_PLAN_HASH,
        backupManifest: fx.manifestPath,
        confirmation: "ca_mau_a03_dev",
      },
      { loadPlan: () => plan, connect: () => editedEdition.db },
    )).rejects.toThrow("Chuyên đề đã biên tập");
    expect(editedEdition.state().sitesCount).toBe(3);
  });

  test("applyPlanCore rejects non-undefined historicalProfiles", async () => {
    const plan = makeSyntheticPlan();
    (plan.editions[0] as Record<string, unknown>).historicalProfiles = [];
    const mock = createSyntheticDb({ plan });
    await expect(mock.db.$transaction(tx => applyPlanCore(tx, plan, "dry-run")))
      .rejects.toThrow("hồ sơ lãnh đạo");
  });
});
