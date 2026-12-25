import type { Prisma } from "../../generated/prisma/client";
import { lockLiveSite, lockSite } from "../sites/admin-sites";
import { SiteError } from "../sites/admin-input";

export type Owner = { siteId: string; traditionId?: never } | { traditionId: string; siteId?: never };

export async function lockOwner(tx: Prisma.TransactionClient, owner: Owner, allowDeleted = false) {
  if (owner.siteId !== undefined) {
    if (allowDeleted) await lockSite(tx, owner.siteId);
    else await lockLiveSite(tx, owner.siteId);
    return;
  }
  const [row] = await tx.$queryRaw<{ deletedAt: Date | null }[]>
    `SELECT "deletedAt" FROM "TraditionArticle" WHERE id = ${owner.traditionId}::uuid FOR UPDATE`;
  if (!row || (!allowDeleted && row.deletedAt)) throw new SiteError(404, "NOT_FOUND", "Không tìm thấy chuyên đề.");
}
