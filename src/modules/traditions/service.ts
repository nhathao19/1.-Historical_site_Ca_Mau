import type { Prisma, PrismaClient, SiteMedia, TraditionArticle } from "../../generated/prisma/client";
import { SiteError, invalid } from "../sites/admin-input";
import { visibleArticle } from "../sites/article";
import { mediaUrl } from "../media/delivery";
import { lockOwner } from "../media/owner";
import { cleanupMedia, type ObjectRemoval } from "../media/cleanup";
import { originals, type Edition } from "./content";
import { editionInput } from "./input";

const include = { media: { where: { objectDeletedAt: null }, orderBy: [{ displayOrder: "asc" }, { id: "asc" }] } } satisfies import("../../generated/prisma/client").Prisma.TraditionArticleInclude;
function missing() { return new SiteError(404, "NOT_FOUND", "Không tìm thấy chuyên đề."); }

function url(file: SiteMedia) {
  if (file.status !== "READY") return null;
  try { return mediaUrl(process.env.MEDIA_DELIVERY_ORIGIN, file.objectKey); }
  catch { return null; }
}

function format(row: TraditionArticle & { media: SiteMedia[] }) {
  const { id, title, slug, lead, sources, updatedAt, deletedAt } = row;
  const milestones = row.milestones as Edition["milestones"];
  const media = row.media.map(file => ({
    id: file.id, status: file.status, type: file.mediaType, displayOrder: file.displayOrder,
    altText: file.altText, updatedAt: file.updatedAt, objectDeletedAt: file.objectDeletedAt,
    url: deletedAt ? null : url(file),
  }));
  const article = visibleArticle(row.article, milestones, media.filter(m => m.status === "READY")).article!;
  return { id, title, slug, lead, sources, updatedAt, deletedAt, milestones, article, media };
}

export async function detail(db: PrismaClient, id: string) {
  const row = await db.traditionArticle.findUnique({ where: { id }, include });
  if (!row) throw missing();
  return format(row);
}

export async function publish(db: PrismaClient, data: Edition, current?: { id: string; version: string }) {
  return db.$transaction(tx => publishIn(tx, data, current));
}

export async function publishIn(tx: Prisma.TransactionClient, data: Edition, current?: { id: string; version: string }) {
  if (current) {
    await lockOwner(tx, { traditionId: current.id });
    const old = await tx.traditionArticle.findUniqueOrThrow({ where: { id: current.id } });
    if (old.slug !== data.slug || old.updatedAt.toISOString() !== current.version)
      throw new SiteError(409, "CONFLICT", "Bài đã thay đổi hoặc đường dẫn không khớp. Hãy tải lại.");
  }
  const ready = current ? await tx.siteMedia.findMany({
    where: { traditionId: current.id, status: "READY", objectDeletedAt: null },
  }) : [];
  const placements = visibleArticle(data.article, data.milestones, ready).article!.placements;
  if (placements.length !== data.article.placements.length || placements.some((p,i) =>
    p.target !== data.article.placements[i].target ||
    (p.target === "hero" && !ready.some(m => m.id === p.mediaId && m.mediaType === "IMAGE"))))
    invalid("article", "Tư liệu chưa sẵn sàng, khác chủ sở hữu hoặc sai vị trí.");
  const saved = current ? await tx.traditionArticle.update({ where: { id: current.id }, data, include })
    : await tx.traditionArticle.create({ data, include });
  return format(saved);
}

export async function remove(db: PrismaClient, id: string, storage?: ObjectRemoval) {
  await db.$transaction(async tx => {
    await lockOwner(tx, { traditionId: id }, true);
    const now = new Date();
    await tx.traditionArticle.updateMany({ where: { id, deletedAt: null }, data: { deletedAt: now } });
    const where = { traditionId: id, objectDeletedAt: null };
    await tx.siteMedia.updateMany({ where: { ...where, deletionRequestedAt: null }, data: { deletionRequestedAt: now } });
    await tx.siteMedia.updateMany({ where, data: { status: "DELETING" } });
  });
  return cleanupMedia(db, { traditionId: id }, storage);
}

export async function seedOriginals(db: PrismaClient) {
  return db.traditionArticle.createMany({ data: originals.map(editionInput), skipDuplicates: true });
}

export async function readings(db?: PrismaClient) {
  const rows = db ? await db.traditionArticle.findMany({ include, orderBy: [{ createdAt: "asc" }, { slug: "asc" }] }) : [];
  const bySlug = new Map(rows.map(row => [row.slug, row]));
  const order = [...new Set([...originals.map(o => o.slug), ...bySlug.keys()])];
  return order.map(slug => {
    const row = bySlug.get(slug);
    if (!row) return { ...originals.find(o => o.slug === slug)!, media: [], removed: false as const };
    if (row.deletedAt) return { slug, removed: true } as const;
    const { title, lead, sources, article, milestones, media } = format(row);
    return { slug, title, lead, sources, article, milestones, removed: false as const,
      media: media.flatMap(m => m.url ? [{ id: m.id, type: m.type, displayOrder: m.displayOrder, url: m.url, altText: m.altText }] : []) };
  });
}

// A configured store is authoritative, including soft deletes. Never retry offline on failure.
export async function publicReadings(url: string | undefined, connect: (url: string) => PrismaClient) {
  if (!url) return process.env.NODE_ENV === "production" ? null : readings();
  try { return await readings(connect(url)); }
  catch { return null; }
}
