import { visibleArticle, type Article } from "./article";
import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { cleanupMedia, safeCleanupError, type ObjectRemoval } from "../media/cleanup";
import { mediaUrl, DeliveryUnavailable } from "../media/delivery";
import { invalid, adminFilters, createInput, patchInput, SiteError, slugCandidate } from "./admin-input";
import { nextCursor } from "./public-page";

type Tx = Prisma.TransactionClient;
const summary = {
  id: true, name: true, slug: true, introduction: true, communeId: true,
  createdAt: true, updatedAt: true, deletedAt: true,
  commune: { select: { id: true, name: true, slug: true } },
} as const;

export async function adminList(db: PrismaClient, params: URLSearchParams) {
  const { query, communeId, includeDeleted, scope, after, limit } = adminFilters(params);
  const rows = await db.site.findMany({
    where: {
      communeId,
      ...(!includeDeleted && { deletedAt: null }),
      ...(query && { name: { contains: query.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } }),
      ...(after && { OR: [
        { name: { gt: after.name } },
        { name: after.name, id: { gt: after.id } },
      ] }),
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: limit + 1, select: summary,
  });
  return { items: rows.slice(0, limit), nextCursor: rows.length > limit ? nextCursor(scope, rows[limit - 1]) : null };
}

const missing = () => new SiteError(404, "SITE_NOT_FOUND", "Không tìm thấy di tích.");

function preview(key: string) {
  try { return mediaUrl(process.env.MEDIA_DELIVERY_ORIGIN, key); }
  catch (error) {
    // Admins still need metadata when delivery is not configured.
    if (error instanceof DeliveryUnavailable) return null;
    throw error;
  }
}

export function adminDetail(db: PrismaClient, id: string) {
  return db.$transaction(tx => readDetail(tx, id), { isolationLevel: "RepeatableRead" });
}

// Read related rows sequentially on the same transaction connection.
async function readDetail(tx: Tx, id: string) {
  const site = await tx.site.findUnique({
    where: { id }, select: { ...summary, article: true, address: true, educationalValue: true },
  });
  if (!site) throw missing();
  const milestones = await tx.siteMilestone.findMany({
    where: { siteId: id }, orderBy: { sortOrder: "asc" },
    select: { id: true, sortOrder: true, title: true, dateLabel: true, description: true },
  });
  const media = await tx.siteMedia.findMany({
    where: { siteId: id }, orderBy: [{ displayOrder: "asc" }, { id: "asc" }],
    select: {
      id: true, objectKey: true, mediaType: true, mimeType: true, sizeBytes: true, status: true,
      altText: true, displayOrder: true, cleanupAttemptCount: true, lastStorageError: true,
      deletionRequestedAt: true, objectDeletedAt: true, createdAt: true, updatedAt: true,
    },
  });
  return { data: {
    ...site, milestones, ...visibleArticle(site.article, milestones, media.filter(m => m.status === "READY" && !m.objectDeletedAt)),
    media: media.map(({ objectKey, mediaType, sizeBytes, lastStorageError, ...item }) => ({
      ...item, type: mediaType,
      sizeBytes: sizeBytes <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(sizeBytes) : sizeBytes.toString(),
      lastStorageError: safeCleanupError(lastStorageError),
      url: !site.deletedAt && item.status === "READY" && !item.objectDeletedAt ? preview(objectKey) : null,
    })),
  } };
}

async function activeCommune(tx: Tx, id: string, onMissing?: () => SiteError) {
  // Keep the commune active through commit, including during a concurrent deactivation.
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Commune" WHERE id = ${id}::uuid AND "isActive" FOR SHARE`;
  if (!rows.length) throw onMissing?.() ?? new SiteError(404, "COMMUNE_NOT_FOUND", "Không tìm thấy xã, phường đang hoạt động.");
}

export async function lockSite(tx: Tx, id: string) {
  const [site] = await tx.$queryRaw<{ communeId: string; deletedAt: Date | null }[]>`
    SELECT "communeId", "deletedAt" FROM "Site" WHERE id = ${id}::uuid FOR UPDATE`;
  if (!site) throw missing();
  return site;
}

export async function lockLiveSite(tx: Tx, id: string) {
  const site = await lockSite(tx, id);
  if (site.deletedAt) throw missing();
  await activeCommune(tx, site.communeId, missing);
}

type Milestones = ReturnType<typeof createInput>["milestones"];

async function saveArticle(tx: Tx, id: string, article?: Article) {
  const site = await tx.site.findUniqueOrThrow({ where: { id }, select: { article: true } });
  if (!article && !site.article) return;
  const points = await tx.siteMilestone.findMany({ where: { siteId: id }, select: { id: true } });
  const media = await tx.siteMedia.findMany({ where: { siteId: id, status: "READY", objectDeletedAt: null },
    select: { id: true, mediaType: true } });
  const next = visibleArticle(article ?? site.article, points, media).article!;
  if (article && (next.placements.length !== article.placements.length ||
      next.placements.some((p, i) => p.target !== article.placements[i].target ||
        (p.target === "hero" && !media.some(m => m.id === p.mediaId && m.mediaType === "IMAGE"))))) {
    invalid("article", "Tư liệu hoặc vị trí không hợp lệ. Hãy kiểm tra tệp sẵn sàng của di tích.");
  }
  await tx.site.update({ where: { id }, data: { article: next } });
}

async function insertMilestones(tx: Tx, siteId: string, milestones: Milestones) {
  if (milestones?.length) {
    await tx.siteMilestone.createMany({ data: milestones.map(m => ({ ...m, siteId })) });
  }
}

export async function createSite(db: PrismaClient, input: ReturnType<typeof createInput>) {
  return db.$transaction(tx => createSiteIn(tx, input));
}

export async function createSiteIn(tx: Tx, input: ReturnType<typeof createInput>) {
  await activeCommune(tx, input.communeId);
  const id = randomUUID();
  // PostgreSQL ON CONFLICT DO NOTHING keeps the transaction usable after a slug race.
  for (let i = 1; i <= (input.explicit ? 1 : 100); i++) {
    const slug = slugCandidate(input.base, i);
    const created = await tx.site.createMany({
      data: [{ id, slug, name: input.name, communeId: input.communeId, ...input.fields }],
      skipDuplicates: true,
    });
    if (!created.count) continue;
    if (input.milestones?.some(m => m.id)) invalid("milestones", "Mốc mới chưa có mã.");
    await insertMilestones(tx, id, input.milestones);
    if (input.article) await saveArticle(tx, id, input.article);
    return readDetail(tx, id);
  }
  throw new SiteError(409, "SLUG_CONFLICT", "Đường dẫn đã được sử dụng. Vui lòng chọn đường dẫn khác.");
}

export async function patchSite(db: PrismaClient, id: string, input: ReturnType<typeof patchInput>) {
  return db.$transaction(tx => patchSiteIn(tx, id, input), { isolationLevel: "RepeatableRead" });
}

export async function patchSiteIn(tx: Tx, id: string, input: ReturnType<typeof patchInput>) {
  const site = await lockSite(tx, id);
  if (site.deletedAt) throw missing();
  await activeCommune(tx, input.communeId ?? site.communeId);
  await tx.site.update({
    where: { id },
    data: { ...input.fields, name: input.name, communeId: input.communeId, updatedAt: new Date() },
    select: { id: true },
  });
  if (input.milestones !== undefined) {
    // Retain validated UUIDs across the atomic replacement, including order swaps.
    const ids = input.milestones.flatMap(m => m.id ? [m.id] : []);
    if (ids.length && await tx.siteMilestone.count({ where: { siteId: id, id: { in: ids } } }) !== ids.length)
      invalid("milestones", "Mã mốc trùng hoặc không thuộc di tích.");
    await tx.siteMilestone.deleteMany({ where: { siteId: id } });
    await insertMilestones(tx, id, input.milestones);
  }
  if (input.article || input.milestones) await saveArticle(tx, id, input.article);
  return readDetail(tx, id);
}

export async function deleteSite(db: PrismaClient, id: string, storage?: ObjectRemoval) {
  await db.$transaction(async tx => {
    const site = await lockSite(tx, id);
    const now = new Date();
    if (!site.deletedAt) {
      await tx.site.update({ where: { id }, data: { deletedAt: now }, select: { id: true } });
    }
    const remaining = { siteId: id, objectDeletedAt: null };
    await tx.siteMedia.updateMany({
      where: { ...remaining, deletionRequestedAt: null },
      data: { status: "DELETING", deletionRequestedAt: now },
    });
    await tx.siteMedia.updateMany({
      where: { ...remaining, status: { not: "DELETING" } }, data: { status: "DELETING" },
    });
  });

  const remaining = await cleanupMedia(db, id, storage);
  return {
    status: remaining ? 202 : 200,
    body: { data: { id, deleted: true, mediaCleanup: { status: remaining ? "PENDING" : "COMPLETED", remaining } } },
  };
}
