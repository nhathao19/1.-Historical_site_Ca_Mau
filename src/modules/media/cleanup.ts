import type { Owner } from "./owner";
import { cleanupDelayMs } from "./storage";
import type { PrismaClient } from "../../generated/prisma/client";

export interface ObjectRemoval {
  // Idempotent. Return true only when the object is confirmed absent.
  remove(objectKey: string): Promise<boolean>;
}

const unavailable = "Chưa cấu hình dịch vụ lưu trữ.";
const unconfirmed = "Chưa xác nhận được việc xóa tệp.";

export function safeCleanupError(value: string | null) {
  if (value === "UPLOAD_METADATA_MISMATCH") return "Thông tin tệp không khớp.";
  return value === null || value === unavailable ? value : unconfirmed;
}

// Call after committing DELETING. Never hold a database lock during storage I/O.
export async function cleanupMedia(db: PrismaClient, owner: Owner | string, storage?: ObjectRemoval, mediaId?: string) {
  // Removing early would re-enable an unexpired conditional PUT on the same key.
  const scope = typeof owner === "string" ? { siteId: owner } : owner;
  const outstanding = { ...scope, id: mediaId, objectDeletedAt: null };
  const pending = await db.siteMedia.findMany({
    where: { ...outstanding, status: "DELETING", createdAt: { lte: new Date(Date.now() - cleanupDelayMs) } },
    select: { id: true, objectKey: true },
  });
  for (const { id, objectKey } of pending) {
    let removed = false;
    try { removed = await storage?.remove(objectKey) === true; }
    catch { /* Provider messages can contain private object names and credentials. */ }

    // A concurrent retry that already confirmed removal must never be overwritten.
    await db.siteMedia.updateMany({
      where: { id, ...scope, objectKey, status: "DELETING", objectDeletedAt: null },
      data: {
        cleanupAttemptCount: { increment: 1 },
        ...(removed
          ? { objectDeletedAt: new Date(), lastStorageError: null }
          : { lastStorageError: storage ? unconfirmed : unavailable }),
      },
    });
  }
  return db.siteMedia.count({ where: outstanding });
}
