import assert from "node:assert/strict";
import { isDeepStrictEqual as same } from "node:util";
import type { Prisma } from "../../src/generated/prisma/client";
import { verifyCommunes } from "../../src/modules/communes/commune-import";
import { articleInput, createInput, patchInput } from "../../src/modules/sites/admin-input";
import { createSiteIn, patchSiteIn } from "../../src/modules/sites/admin-sites";
import { visibleArticle } from "../../src/modules/sites/article";
import { originals } from "../../src/modules/traditions/content";
import { editionInput } from "../../src/modules/traditions/input";
import { publishIn } from "../../src/modules/traditions/service";
import type { Expansion } from "./expansion";

export type Tx = Prisma.TransactionClient;

export const APPROVED_PLAN_HASH = "1b2e0379421286d8c25d90e9e7ca8f3dcc54dc6e1ede2c02314eb26711b430e6";
export const DEV_DB_NAME = "ca_mau_a03_dev";
export const DEV_DB_ROLE = "ca_mau_dev";
export const DEV_DB_HOST = "127.0.0.1";
export const DEV_DB_PORT = 5432;
export const DEV_DB_SCHEMA = "public";

export const REQUIRED_MIGRATIONS = [
  "20261224000100_initial_schema",
  "20261225000100_site_article",
  "20261225000200_traditions",
  "20261225000300_historical_profiles",
] as const;

export type ApplyMode = "dry-run" | "apply";

export type PlanAction = {
  kind: "site" | "edition";
  slug: string;
  action: "CREATE" | "SUPPLEMENT" | "EDITION_CREATE" | "EDITION_UPDATE" | "SKIP";
  milestones: number;
  preservedMilestoneIds: number;
};

export type ApplyCounts = {
  created: number;
  supplemented: number;
  editions: number;
  skipped: number;
};

export type ApplyCoreOutput = {
  result: ApplyCounts;
  actions: PlanAction[];
};

export async function assertLocalDevTxGuard(tx: Tx) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Từ chối chạy trong môi trường production.");
  }
  const [row] = await tx.$queryRaw<{ ok: boolean }[]>`
    SELECT current_database() = ${DEV_DB_NAME}
      AND current_user = ${DEV_DB_ROLE}
      AND inet_server_addr() = ${DEV_DB_HOST}::inet
      AND inet_server_port() = ${DEV_DB_PORT}
      AND current_schema() = ${DEV_DB_SCHEMA}
      AND (SELECT datdba = current_user::regrole FROM pg_database WHERE datname = current_database()) AS ok`;
  if (row?.ok !== true) {
    throw new Error("Sai máy chủ, DB, schema hoặc chủ sở hữu.");
  }
}

export async function checkMigrationPrerequisites(tx: Tx) {
  const [migrationsTable] = await tx.$queryRaw<{ exists: boolean }[]>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists`;
  if (!migrationsTable?.exists) {
    throw new Error("Thiếu bảng _prisma_migrations trong schema public.");
  }

  const applied = await tx.$queryRaw<{ migration_name: string }[]>`
    SELECT migration_name
    FROM "_prisma_migrations"
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  const appliedSet = new Set(applied.map(r => r.migration_name));
  const missing = REQUIRED_MIGRATIONS.filter(name => !appliedSet.has(name));
  if (missing.length) {
    throw new Error(
      "Thiếu migration bắt buộc: " + missing.join(", ") + ". DUKE cần migrate riêng trước khi áp dụng.",
    );
  }

  const [schema] = await tx.$queryRaw<{
    hasTraditionTable: boolean;
    hasProfilesColumn: boolean;
    hasSiteMediaTraditionId: boolean;
  }[]>`
    SELECT
      to_regclass('public."TraditionArticle"') IS NOT NULL AS "hasTraditionTable",
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'TraditionArticle' AND column_name = 'historicalProfiles'
      ) AS "hasProfilesColumn",
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'SiteMedia' AND column_name = 'traditionId'
      ) AS "hasSiteMediaTraditionId"`;
  if (!schema?.hasTraditionTable || !schema.hasProfilesColumn || !schema.hasSiteMediaTraditionId) {
    throw new Error("Schema DB thiếu bảng hoặc cột của migrations traditions/historical_profiles.");
  }
}

export async function checkedArticle(
  tx: Tx,
  owner: { siteId: string } | { traditionId: string },
  raw: unknown,
  points: { id: string }[],
) {
  const article = articleInput(raw);
  const files = await tx.siteMedia.findMany({ where: { ...owner, status: "READY", objectDeletedAt: null } });
  assert(same(visibleArticle(article, points, files).article, article), "Tư liệu hoặc vị trí đã thay đổi");
  assert(
    !article.placements.some(p =>
      p.target === "hero" && !files.some(m => m.id === p.mediaId && m.mediaType === "IMAGE")),
    "Sai loại ảnh đầu bài",
  );
  return article;
}

export async function applyPlanCore(tx: Tx, plan: Expansion, mode: ApplyMode): Promise<ApplyCoreOutput> {
  const areas = await verifyCommunes(tx);
  const result: ApplyCounts = { created: 0, supplemented: 0, editions: 0, skipped: 0 };
  const actions: PlanAction[] = [];

  for (const item of [...plan.sites, ...plan.updates]) {
    const { slug, name, code, data } = item;
    const area = areas.find(a => a.sourceCode === code);
    assert(area, "Thiếu địa bàn " + code);
    const communeId = area.id;
    const found = await tx.site.findMany({
      where: { OR: [{ slug }, { name: { equals: name, mode: "insensitive" } }] },
      include: { milestones: { orderBy: { sortOrder: "asc" } } },
    });
    if (!found.length && !("base" in item)) {
      if (mode === "apply") {
        await createSiteIn(tx, createInput({ ...data, slug, name, communeId }));
      }
      result.created++;
      actions.push({
        kind: "site",
        slug,
        action: "CREATE",
        milestones: data.milestones.length,
        preservedMilestoneIds: 0,
      });
      continue;
    }
    const row = found[0];
    assert(
      found.length === 1 && !row.deletedAt && row.slug === slug && row.name === name &&
      row.communeId === communeId,
      "Sai định danh " + slug,
    );
    const { address, introduction, educationalValue, milestones } = row;
    const { sections, placements } = await checkedArticle(tx, { siteId: row.id }, row.article, milestones);
    const current = {
      address,
      introduction,
      educationalValue,
      article: { sections, placements: [] },
      milestones: milestones.map(({ title, dateLabel, description, sortOrder }) => ({
        title, dateLabel, description, sortOrder,
      })),
    };
    if (same(current, data)) {
      result.skipped++;
      actions.push({
        kind: "site",
        slug,
        action: "SKIP",
        milestones: milestones.length,
        preservedMilestoneIds: milestones.length,
      });
      continue;
    }
    const update = plan.updates.find(u => u.slug === slug);
    assert(update && same(current, update.base), "Nội dung khác bản duyệt " + slug);
    const next = data.milestones.map(m => {
      const old = milestones.find(p => p.dateLabel === m.dateLabel && p.title === m.title);
      return old ? { ...m, id: old.id } : m;
    });
    assert(milestones.every(p => next.some(m => "id" in m && m.id === p.id)), "Thiếu mã mốc cũ");
    if (mode === "apply") {
      await patchSiteIn(tx, row.id, patchInput({
        educationalValue: data.educationalValue,
        article: { ...data.article, placements },
        milestones: next,
      }));
    }
    result.supplemented++;
    actions.push({
      kind: "site",
      slug,
      action: "SUPPLEMENT",
      milestones: next.length,
      preservedMilestoneIds: milestones.length,
    });
  }

  for (const edition of plan.editions) {
    const { slug } = edition;
    assert.equal(slug, "llvt-ca-mau", "Chỉ cho phép cập nhật chuyên đề LLVT");
    // Ensure historicalProfiles is never overwritten by the editorial content apply.
    assert.equal(edition.historicalProfiles, undefined, "Không được sửa hồ sơ lãnh đạo");
    const old = await tx.traditionArticle.findUnique({ where: { slug } });
    assert(!old?.deletedAt, "Từ chối đăng lại bài đã ẩn");
    if (!old) {
      if (mode === "apply") {
        await publishIn(tx, edition);
      }
      result.editions++;
      actions.push({
        kind: "edition",
        slug,
        action: "EDITION_CREATE",
        milestones: edition.milestones.length,
        preservedMilestoneIds: 0,
      });
      continue;
    }
    const { title, lead, sources, milestones } = old;
    const current = editionInput({ slug, title, lead, sources, milestones, article: old.article });
    const { placements } = await checkedArticle(tx, { traditionId: old.id }, old.article, current.milestones);
    current.article.placements = [];
    if (same(current, edition)) {
      result.skipped++;
      actions.push({
        kind: "edition",
        slug,
        action: "SKIP",
        milestones: current.milestones.length,
        preservedMilestoneIds: current.milestones.length,
      });
      continue;
    }
    assert(same(current, originals.find(o => o.slug === slug)), "Chuyên đề đã biên tập " + slug);
    const next = editionInput({ ...edition, article: { ...edition.article, placements } });
    assert.equal(next.historicalProfiles, undefined, "Không được sửa hồ sơ lãnh đạo");
    if (mode === "apply") {
      // Reject removed placement targets rather than silently moving their media.
      await publishIn(tx, next, { id: old.id, version: old.updatedAt.toISOString() });
    }
    result.editions++;
    actions.push({
      kind: "edition",
      slug,
      action: "EDITION_UPDATE",
      milestones: next.milestones.length,
      preservedMilestoneIds: current.milestones.filter(m =>
        next.milestones.some(nm => nm.id === m.id)).length,
    });
  }

  return { result, actions };
}
