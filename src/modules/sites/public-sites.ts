import { visibleArticle } from "./article";
import type { PrismaClient } from "../../generated/prisma/client";
import { mediaUrl } from "../media/delivery";
import { nextCursor, readPage } from "./public-page";

const mediaOrder = [{ displayOrder: "asc" as const }, { id: "asc" as const }];
const summary = { id: true, slug: true, name: true, introduction: true } as const;

export async function listSites(db: PrismaClient, slug: string, params: URLSearchParams, origin?: string) {
  const { limit, after } = readPage(slug, params);
  const row = await db.commune.findUnique({
    where: { slug, isActive: true },
    select: {
      id: true, slug: true, name: true,
      sites: {
        where: {
          deletedAt: null,
          ...(after && { OR: [
            { name: { gt: after.name } },
            { name: after.name, id: { gt: after.id } },
          ] }),
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: limit + 1,
        select: {
          ...summary,
          media: {
            where: { mediaType: "IMAGE", status: "READY" },
            orderBy: mediaOrder, take: 1, select: { objectKey: true },
          },
        },
      },
    },
  });
  if (!row) return null;
  const { sites, ...commune } = row;
  const items = sites.slice(0, limit).map(({ media, ...site }) => ({
    ...site, coverImageUrl: media.length ? mediaUrl(origin, media[0].objectKey) : null,
  }));
  return { commune, items, nextCursor: sites.length > limit ? nextCursor(slug, sites[limit - 1]) : null };
}

export async function siteDetail(db: PrismaClient, slug: string, origin?: string) {
  const row = await db.site.findUnique({
    where: { slug, deletedAt: null, commune: { isActive: true } },
    select: {
      ...summary, article: true, address: true, educationalValue: true,
      commune: { select: { slug: true, name: true } },
      milestones: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, sortOrder: true, dateLabel: true, title: true, description: true },
      },
      media: {
        where: { status: "READY", objectDeletedAt: null }, orderBy: mediaOrder,
        select: { id: true, mediaType: true, objectKey: true, altText: true, displayOrder: true },
      },
    },
  });
  if (!row) return null;
  const { media, article, ...site } = row;
  return { data: {
    ...site, ...visibleArticle(article, site.milestones, media),
    media: media.map(({ id, mediaType, objectKey, altText, displayOrder }) => ({
      id, type: mediaType, url: mediaUrl(origin, objectKey), altText, displayOrder,
    })),
  } };
}
