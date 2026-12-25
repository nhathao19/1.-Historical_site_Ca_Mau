import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { createClient } from "../../src/server/persistence/prisma";
import { targetUrl, testName } from "../../scripts/auth-target";
import { patchInput } from "../../src/modules/sites/admin-input";
import { patchSite } from "../../src/modules/sites/admin-sites";
import { siteDetail } from "../../src/modules/sites/public-sites";
import { withCommunes } from "./fixture";

test("editorial ownership, rollback, identity across swaps, legacy detach and deleted media", async () => {
  const db = createClient(targetUrl(testName));
  try {
    await withCommunes(db, async ([communeId], slug) => {
      const { id } = await db.site.create({ data: { communeId, slug, name: "Original" } });
      const other = await db.site.create({ data: { communeId, slug: slug + "-other", name: "Other" } });
      const write = (data: unknown) => patchSite(db, id, patchInput(data));
      const read = async () => (await siteDetail(db, slug, "https://fixture.invalid"))!.data;
      expect(await read()).not.toHaveProperty("article");
      const point = (sortOrder: number) => ({ sortOrder, title: "Mốc " + sortOrder });
      const [a,b] = (await write({ milestones: [point(0), point(1)] })).data.milestones;
      const foreign = await db.siteMilestone.create({ data: { ...point(0), siteId: other.id } });
      await expect(write({ milestones: [{ ...point(0), id: foreign.id }] })).rejects.toMatchObject({ status: 400 });
      const file = (siteId: string, status: "READY" | "PENDING" | "FAILED") => db.siteMedia.create({
        data: { siteId, status, objectKey: randomUUID(), mediaType: "IMAGE", mimeType: "image/png", sizeBytes: 1, displayOrder: 0 },
      });
      const ready = await file(id, "READY");
      const target = "milestone:" + a.id;
      const save = (mediaId: string, to = target) => write({ name: "Changed",
        article: { sections: [], placements: [{ mediaId, target: to, caption: "Caption" }] } });
      for (const bad of [await file(other.id, "READY"), await file(id, "PENDING"), await file(id, "FAILED"), { id: randomUUID() }])
        await expect(save(bad.id)).rejects.toMatchObject({ status: 400 });
      await expect(save(ready.id, "milestone:" + foreign.id)).rejects.toMatchObject({ status: 400 });
      expect((await read()).name).toBe("Original");
      const video = await file(id, "READY");
      await db.siteMedia.update({ where: { id: video.id }, data: { mediaType: "VIDEO", mimeType: "video/webm" } });
      await expect(save(video.id, "hero")).rejects.toMatchObject({ status: 400 });
      await save(video.id);
      expect((await read()).article?.placements[0].mediaId).toBe(video.id);
      await save(ready.id);
      await write({ milestones: [{ ...a, title: "Edited", sortOrder: 1 }, { ...b, sortOrder: 0 }] });
      expect((await read()).milestones[1].id).toBe(a.id);
      expect((await read()).article?.placements[0].target).toBe(target);
      await write({ milestones: [point(0)] });
      expect((await read()).article?.placements[0].target).toBe("gallery");
      expect((await read()).media).toHaveLength(2);
      await db.siteMedia.update({ where: { id: ready.id }, data: { status: "DELETING", deletionRequestedAt: new Date() } });
      expect((await read()).article?.placements).toEqual([]);
    });
  } finally { await db.$disconnect(); }
});
