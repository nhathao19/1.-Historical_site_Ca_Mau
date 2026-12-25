import { expect, test, vi } from "vitest";
import { guard, testName, targetUrl } from "../../scripts/auth-target";
import { createClient } from "../../src/server/persistence/prisma";
import { originals } from "../../src/modules/traditions/content";
import { publish, readings, remove, seedOriginals } from "../../src/modules/traditions/service";
import { issueIntent, completeMedia, patchMedia, deleteMedia } from "../../src/modules/media/service";
import { mediaPatch } from "../../src/modules/media/input";
import { cleanupDelayMs } from "../../src/modules/media/storage";

test("independent articles, replay, owner scope, READY, stale edit, soft delete and delayed cleanup", async () => {
  const db = createClient(targetUrl(testName));
  const ids: string[] = [];
  const store = { sign: async () => "https://offline.invalid", head: async () => ({ bytes: 10, mime: "image/jpeg" }), remove: vi.fn(async () => true) };
  vi.stubEnv("MEDIA_DELIVERY_ORIGIN", "https://offline.invalid");
  try {
    await guard(db, testName);
    if (await db.traditionArticle.count()) throw Error("Cần DB test trống");
    expect(await readings(db)).toHaveLength(2);
    expect((await seedOriginals(db)).count).toBe(2);
    const [a,b] = await db.traditionArticle.findMany({ orderBy: { slug: "asc" } });
    ids.push(a.id, b.id);
    expect((await seedOriginals(db)).count).toBe(0);
    const input = { traditionId: a.id, sizeBytes: 10, mediaType: "IMAGE", mimeType: "image/jpeg", altText: "Ảnh" } as const;
    const id = (await issueIntent(db, input, store)).data.mediaId;
    const edit = (row: typeof a) => publish(db, { ...originals[Number(row === b)], article: {
      ...originals[Number(row === b)].article, placements: [{ mediaId: id, target: "hero", caption: "Ảnh thử", credit: "", source: "" }],
    } }, { id: row.id, version: row.updatedAt.toISOString() });
    await expect(edit(a)).rejects.toMatchObject({ status: 400 });
    await expect(completeMedia(db, id, store)).rejects.toMatchObject({ status: 404 });
    await expect(completeMedia(db, id, store, b.id)).rejects.toMatchObject({ status: 404 });
    expect((await completeMedia(db, id, store, a.id)).data.status).toBe("READY");
    await expect(edit(b)).rejects.toMatchObject({ status: 400 });
    await expect(patchMedia(db, id, mediaPatch({ altText: "x" }), b.id)).rejects.toMatchObject({ status: 404 });
    await expect(deleteMedia(db, id, store)).rejects.toMatchObject({ status: 404 });
    await edit(a);
    await expect(edit(a)).rejects.toMatchObject({ status: 409 });
    expect((await readings(db))[0].media).toHaveLength(1);
    expect(await remove(db, a.id, store)).toBe(1);
    expect((await readings(db))[0].removed).toBe(true);
    expect(store.remove).not.toHaveBeenCalled();
    await expect(completeMedia(db, id, store, a.id)).rejects.toMatchObject({ status: 404 });
    await db.siteMedia.update({ where: { id }, data: { createdAt: new Date(Date.now() - cleanupDelayMs - 1000) } });
    expect(await remove(db, a.id, store)).toBe(0);
    expect(store.remove).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
    try {
      await guard(db, testName);
      await db.siteMedia.deleteMany({ where: { traditionId: { in: ids } } });
      await db.traditionArticle.deleteMany({ where: { id: { in: ids } } });
    } finally { await db.$disconnect(); }
  }
});
