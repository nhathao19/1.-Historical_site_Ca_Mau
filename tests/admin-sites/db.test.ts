import { expect, test } from "vitest";
import { createClient } from "../../src/server/persistence/prisma";
import { targetUrl, testName } from "../../scripts/auth-target";
import { adminDetail, createSite, deleteSite, patchSite } from "../../src/modules/sites/admin-sites";
import { createInput, patchInput } from "../../src/modules/sites/admin-input";
import { withCommunes } from "./fixture";

const point = (title: string) => ({ title, sortOrder: 0 });

test("concurrent slugs, atomic milestone rollback, media deletion and retries", async () => {
  const db = createClient(targetUrl(testName));
  try {
    await withCommunes(db, async ([communeId], prefix) => {
      const input = createInput({ communeId, name: prefix, milestones: [point("Ban đầu")] });
      const created = await Promise.all([createSite(db, input), createSite(db, input)]);
      expect(created.map(r => r.data.slug).sort()).toEqual([prefix, prefix + "-2"]);
      const { id } = created[0].data;
      let written = false;
      const failing = db.$extends({
        query: { siteMilestone: { async createMany({ args, query }) {
          await query(args);
          written = true;
          throw Error("rollback probe");
        } } },
      });
      await expect(patchSite(failing as unknown as typeof db, id,
        patchInput({ name: "Không lưu", milestones: [point("Thay thế")] }))).rejects.toThrow("rollback probe");
      expect(written).toBe(true);
      expect((await adminDetail(db, id)).data).toEqual(created[0].data);

      const edits = await Promise.allSettled(["Một", "Hai"].map(name =>
        patchSite(db, id, patchInput({ name, milestones: [point(name), { title: name, sortOrder: 1 }] }))));
      expect(edits.some(r => r.status === "fulfilled")).toBe(true);
      const edited = (await adminDetail(db, id)).data;
      expect(edited.milestones.map(m => m.title)).toEqual([edited.name, edited.name]);

      await db.siteMedia.createMany({ data: (["READY", "PENDING", "FAILED", "DELETING"] as const).map((status, i) => ({
        siteId: id, createdAt: new Date(Date.now() - 600000), objectKey: prefix + "/" + i, mediaType: "IMAGE", status,
        displayOrder: i, mimeType: "image/png", sizeBytes: BigInt(50),
      })) });
      const noProvider = await deleteSite(db, id);
      expect(noProvider).toEqual({ status: 202, body: { data: {
        id, deleted: true, mediaCleanup: { status: "PENDING", remaining: 4 },
      } } });
      const pending = (await adminDetail(db, id)).data;
      expect(pending.media.every(m => m.status === "DELETING" && m.deletionRequestedAt &&
        m.cleanupAttemptCount === 1 && m.lastStorageError && !m.objectDeletedAt && !m.url)).toBe(true);
      expect(pending.milestones).toEqual(edited.milestones);
      await expect(patchSite(db, id, patchInput({ name: "Thử sửa" }))).rejects.toMatchObject({ status: 404 });

      const partial = await deleteSite(db, id, { async remove(key) {
        if (key.endsWith("/1")) throw Error("private error " + key);
        return !key.endsWith("/2");
      } });
      expect(partial.status).toBe(202);
      expect(partial.body.data.mediaCleanup.remaining).toBe(2);
      const failed = (await adminDetail(db, id)).data;
      expect(failed.media[1].lastStorageError).not.toContain("private");
      expect((await db.siteMedia.findMany({ where: { siteId: id } })).every(m =>
        !m.lastStorageError?.includes(prefix))).toBe(true);

      const retried: string[] = [];
      const storage = { async remove(key: string) { retried.push(key); return true; } };
      const complete = await deleteSite(db, id, storage);
      expect(complete.status).toBe(200);
      expect(complete.body.data.mediaCleanup).toEqual({ status: "COMPLETED", remaining: 0 });
      expect(await deleteSite(db, id, storage)).toEqual(complete);
      expect(retried.sort()).toEqual([prefix + "/1", prefix + "/2"]);
      const final = (await adminDetail(db, id)).data;
      expect(final.deletedAt).toEqual(pending.deletedAt);
      expect(final.media.map(m => m.deletionRequestedAt)).toEqual(pending.media.map(m => m.deletionRequestedAt));
      expect(final.media.every(m => m.status === "DELETING" && m.objectDeletedAt && !m.lastStorageError && !m.url)).toBe(true);
      expect(final.media.map(m => m.cleanupAttemptCount)).toEqual([2, 3, 3, 2]);

      const other = created[1].data.id;
      await db.siteMedia.create({ data: { siteId: other, createdAt: new Date(Date.now() - 600000), objectKey: prefix + "/race",
        status: "READY", mediaType: "IMAGE", displayOrder: 0, mimeType: "image/png", sizeBytes: BigInt(10) } });
      let nestedStatus = 0;
      const delayedFailure = await deleteSite(db, other, { async remove() {
        nestedStatus = (await deleteSite(db, other, { async remove() { return true; } })).status;
        return false;
      } });
      expect(nestedStatus).toBe(200);
      expect(delayedFailure.status).toBe(200);
      expect((await adminDetail(db, other)).data.media[0]).toMatchObject({
        status: "DELETING", lastStorageError: null, cleanupAttemptCount: 1, objectDeletedAt: expect.any(Date),
      });
    });
  } finally { await db.$disconnect(); }
}, 30000);
