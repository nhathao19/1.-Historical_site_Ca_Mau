import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { createClient } from "../../src/server/persistence/prisma";
import { targetUrl, testName } from "../../scripts/auth-target";
import { deleteSite } from "../../src/modules/sites/admin-sites";
import { siteDetail } from "../../src/modules/sites/public-sites";
import { completeMedia, deleteMedia, issueIntent, patchMedia } from "../../src/modules/media/service";
import { mediaPatch } from "../../src/modules/media/input";
import { cleanupDelayMs, type MediaStorage } from "../../src/modules/media/storage";
import { withCommunes } from "../admin-sites/fixture";

const actual = { bytes: 10, mime: "image/png" };
async function fixture(run: (db: ReturnType<typeof createClient>, siteId: string, slug: string,
  storage: MediaStorage, issue: (store?: MediaStorage, target?: string) => Promise<string>) => Promise<void>) {
  const db = createClient(targetUrl(testName));
  const storage: MediaStorage = {
    sign: async () => "https://offline.invalid",
    head: async () => actual,
    remove: vi.fn(async () => true),
  };
  try {
    await withCommunes(db, async ([communeId, , inactive], slug) => {
      const { id } = await db.site.create({ data: { name: slug, slug, communeId } });
      const input = { siteId: id, sizeBytes: 10, mediaType: "IMAGE", mimeType: actual.mime, altText: "Ảnh" } as const;
      const issue = async (store = storage, target = id) =>
        (await issueIntent(db, { ...input, siteId: target }, store)).data.mediaId;
      const hidden = await db.site.create({ data: { name: slug, slug: slug + "-inactive", communeId: inactive } });
      await expect(issue(storage, hidden.id)).rejects.toMatchObject({ status: 404, code: "SITE_NOT_FOUND" });
      await run(db, id, slug, storage, issue);
    });
  } finally { await db.$disconnect(); }
}

test("PENDING, validation by HEAD, READY replay, PATCH and public visibility", () =>
  fixture(async (db, siteId, slug, storage, issue) => {
    const visible = async () => (await siteDetail(db, slug, "https://delivery.invalid"))?.data.media;
    await expect(issue(storage, randomUUID())).rejects.toMatchObject({ code: "SITE_NOT_FOUND" });
    const fail = async () => { throw Error("private fixture"); };
    await expect(issue({ ...storage, sign: fail })).rejects.toMatchObject({ status: 503 });
    expect(await db.siteMedia.count({ where: { siteId } })).toBe(0);
    const id = await issue();
    const row = await db.siteMedia.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("PENDING");
    expect(await visible()).toEqual([]);
    await expect(patchMedia(db, id, mediaPatch({ altText: null }))).rejects.toMatchObject({ status: 409 });
    await expect(completeMedia(db, id, { ...storage, head: fail })).rejects.toMatchObject({ status: 503 });
    await expect(completeMedia(db, id, { ...storage, head: async () => null }))
      .rejects.toMatchObject({ status: 409, code: "UPLOAD_NOT_FOUND" });
    const head = vi.fn(async () => actual);
    const [ready, again] = await Promise.all([completeMedia(db, id, { ...storage, head }),
      completeMedia(db, id, { ...storage, head })]);
    expect(head).toHaveBeenCalledWith(row.objectKey);
    expect(ready.data.status).toBe("READY");
    expect(again).toEqual(ready);
    expect(await completeMedia(db, id)).toEqual(ready);
    expect((await patchMedia(db, id, mediaPatch({ displayOrder: 3 }))).data.altText).toBe("Ảnh");
    await patchMedia(db, id, mediaPatch({ altText: null }));
    const media = await visible();
    expect(media).toHaveLength(1);
    expect(media?.[0]).toMatchObject({ id, altText: null, displayOrder: 3 });
    expect(JSON.stringify(media)).not.toMatch(/objectKey|lastStorageError|cleanupAttemptCount|uploadUrl/);
    expect((await deleteMedia(db, id, storage)).status).toBe(202);
    expect(await visible()).toEqual([]);
    expect(storage.remove).not.toHaveBeenCalled();
  }));

test("size and MIME mismatch persist FAILED until cleanup, never public", () =>
  fixture(async (db, siteId, slug, storage, issue) => {
    for (const meta of [{ ...actual, bytes: 11 }, { ...actual, mime: "image/jpeg" }]) {
      const id = await issue();
      await expect(completeMedia(db, id, { ...storage, head: async () => meta }))
        .rejects.toMatchObject({ status: 422, code: "UPLOAD_METADATA_MISMATCH" });
      expect(await db.siteMedia.findUnique({ where: { id } })).toMatchObject({
        status: "FAILED", deletionRequestedAt: expect.any(Date), lastStorageError: expect.any(String),
      });
      await expect(completeMedia(db, id, storage)).rejects.toMatchObject({ status: 409 });
    }
    expect((await siteDetail(db, slug))?.data.media).toEqual([]);
    expect((await deleteSite(db, siteId, storage)).status).toBe(202);
    expect(storage.remove).not.toHaveBeenCalled();
  }));

test("retry after signature expiry plus grace period, sanitized errors and targeted removal", () =>
  fixture(async (db, siteId, _slug, storage, issue) => {
    const id = await issue();
    const other = await issue();
    const erase = (store?: MediaStorage) => deleteMedia(db, id, store);
    expect((await erase(storage)).status).toBe(202);
    await deleteMedia(db, other, storage);
    // Signature has expired, but cleanup must still respect the extra minute.
    await db.siteMedia.update({ where: { id }, data: { createdAt: new Date(Date.now() - 310000) } });
    expect((await erase(storage)).status).toBe(202);
    expect(storage.remove).not.toHaveBeenCalled();
    await db.siteMedia.updateMany({ where: { siteId }, data: { createdAt: new Date(Date.now() - cleanupDelayMs - 1000) } });
    expect((await erase()).status).toBe(202);
    expect((await erase({ ...storage, remove: async () => { throw Error("private fixture"); } })).status).toBe(202);
    const row = await db.siteMedia.findUniqueOrThrow({ where: { id } });
    expect(row.lastStorageError).not.toContain("private");
    expect(row.cleanupAttemptCount).toBe(2);
    expect((await erase(storage)).status).toBe(200);
    expect((await erase(storage)).status).toBe(200);
    expect(storage.remove).toHaveBeenCalledExactlyOnceWith(row.objectKey);
    expect(await db.siteMedia.findUnique({ where: { id: other } })).toMatchObject({ objectDeletedAt: null });
    expect((await deleteSite(db, siteId, storage)).status).toBe(200);
    expect(storage.remove).toHaveBeenCalledTimes(2);
  }));

test.each(["media", "site"])("late HEAD cannot resurrect deleted %s", target =>
  fixture(async (db, siteId, _slug, storage, issue) => {
    const id = await issue();
    const head = async () => {
      const result = target === "site" ? await deleteSite(db, siteId, storage) : await deleteMedia(db, id, storage);
      expect(result.status).toBe(202);
      return actual;
    };
    await expect(completeMedia(db, id, { ...storage, head })).rejects.toMatchObject({ status: target === "site" ? 404 : 409 });
    if (target === "site") await expect(issue()).rejects.toMatchObject({ code: "SITE_NOT_FOUND" });
    expect(await db.siteMedia.findUnique({ where: { id } })).toMatchObject({ status: "DELETING", objectDeletedAt: null });
    expect(storage.remove).not.toHaveBeenCalled();
  }));
