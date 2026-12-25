import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient, SiteMedia } from "../../generated/prisma/client";
import { SiteError } from "../sites/admin-input";
import { lockOwner, type Owner } from "./owner";
import { cleanupMedia, type ObjectRemoval } from "./cleanup";
import { allowed, type intentInput, type mediaPatch, unavailable } from "./input";
import { lifetimeSeconds, type MediaStorage } from "./storage";

function conflict() {
  return new SiteError(409, "CONFLICT", "Trạng thái tệp đã thay đổi. Vui lòng tải lại.");
}

async function find(db: Prisma.TransactionClient, id: string, traditionId?: string) {
  const row = await db.siteMedia.findUnique({ where: { id, traditionId: traditionId ?? null } });
  if (!row) throw new SiteError(404, "NOT_FOUND", "Không tìm thấy tệp.");
  return row;
}

function parent(row: SiteMedia): Owner {
  return row.traditionId ? { traditionId: row.traditionId } : { siteId: row.siteId! };
}

function response({ id, mediaType, mimeType, sizeBytes, status, displayOrder, altText }: SiteMedia) {
  return { data: { id, type: mediaType, mimeType, status, displayOrder, altText,
    sizeBytes: sizeBytes <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(sizeBytes) : sizeBytes.toString() } };
}

export async function issueIntent(db: PrismaClient, input: Omit<ReturnType<typeof intentInput>, 'siteId'> & Owner, storage?: MediaStorage) {
  if (!storage) throw unavailable();
  const objectKey = "media/" + randomUUID();
  const createdAt = new Date(Math.floor(Date.now() / 1000) * 1000);
  const expiresAt = new Date(createdAt.getTime() + lifetimeSeconds * 1000);
  const uploadUrl = await storage.sign(objectKey, input.mimeType, input.sizeBytes, createdAt)
    .catch(() => { throw unavailable(); });
  const mediaId = await db.$transaction(async tx => {
    await lockOwner(tx, input);
    if (expiresAt.getTime() <= Date.now()) throw unavailable();
    const row = await tx.siteMedia.create({
      data: { ...input, sizeBytes: BigInt(input.sizeBytes), objectKey, status: "PENDING", displayOrder: 0, createdAt },
      select: { id: true },
    });
    return row.id;
  });
  return { data: { mediaId, uploadUrl, method: "PUT", expiresAt: expiresAt.toISOString(),
    requiredHeaders: { "Content-Type": input.mimeType, "If-None-Match": "*" } } };
}

// All mutations serialize on the parent article, including deletion of the entire site.
// HEAD is outside the lock. Re-read state after I/O before applying its result.
export async function completeMedia(db: PrismaClient, id: string, storage?: MediaStorage, traditionId?: string) {
  const initial = await find(db, id, traditionId);
  let metadata: Awaited<ReturnType<MediaStorage["head"]>> = null;
  if (initial.status === "PENDING") {
    if (!storage) throw unavailable();
    metadata = await storage.head(initial.objectKey).catch(() => { throw unavailable(); });
  }
  const result = await db.$transaction(async tx => {
    await lockOwner(tx, parent(initial));
    const row = await find(tx, id, traditionId);
    if (row.status === "READY") return row;
    if (row.status !== "PENDING" || row.objectKey !== initial.objectKey) throw conflict();
    if (!metadata) throw new SiteError(409, "UPLOAD_NOT_FOUND", "Chưa tìm thấy tệp đã tải lên.");
    const valid = metadata.mime === row.mimeType && allowed(row.mediaType, row.mimeType) &&
      typeof metadata.bytes === "number" && Number.isSafeInteger(metadata.bytes) &&
      metadata.bytes > 0 && BigInt(metadata.bytes) === row.sizeBytes;
    return tx.siteMedia.update({
      where: { id, status: "PENDING" },
      data: valid ? { status: "READY" } : {
        status: "FAILED", deletionRequestedAt: new Date(), lastStorageError: "UPLOAD_METADATA_MISMATCH",
      },
    });
  });
  // Commit FAILED before returning the validation error.
  if (result.status === "FAILED") {
    throw new SiteError(422, "UPLOAD_METADATA_MISMATCH", "Loại hoặc kích thước tệp không khớp khai báo.");
  }
  return response(result);
}

export async function patchMedia(db: PrismaClient, id: string, data: ReturnType<typeof mediaPatch>, traditionId?: string) {
  return db.$transaction(async tx => {
    const media = await find(tx, id, traditionId);
    await lockOwner(tx, parent(media));
    if ((await find(tx, id, traditionId)).status !== "READY") throw conflict();
    return response(await tx.siteMedia.update({ where: { id, status: "READY" }, data }));
  });
}

export async function deleteMedia(db: PrismaClient, id: string, storage?: ObjectRemoval, traditionId?: string) {
  const owner = await db.$transaction(async tx => {
    const media = await find(tx, id, traditionId);
    await lockOwner(tx, parent(media), true);
    const row = await find(tx, id, traditionId);
    if (!row.objectDeletedAt && (row.status !== "DELETING" || !row.deletionRequestedAt)) {
      await tx.siteMedia.update({ where: { id }, data: {
        status: "DELETING", deletionRequestedAt: row.deletionRequestedAt ?? new Date(),
      } });
    }
    return parent(row);
  });
  const remaining = await cleanupMedia(db, owner, storage, id);
  return {
    status: remaining ? 202 : 200,
    body: { data: { id, status: remaining ? "PENDING" : "COMPLETED" } },
  };
}
