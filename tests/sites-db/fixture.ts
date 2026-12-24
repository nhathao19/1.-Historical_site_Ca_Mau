import { randomUUID } from "node:crypto";
import { guard, targetUrl, testName } from "../../scripts/auth-target";
import { createClient } from "../../src/server/persistence/prisma";

export async function withSites(run: (fixture: ReturnType<typeof sample>, url: string) => Promise<void>) {
  const url = targetUrl(testName);
  const db = createClient(url);
  const fixture = sample();
  const { communes, sites, media, milestones } = fixture;
  try {
    await guard(db, testName);
    if (await db.commune.count() || await db.admin.count()) throw Error("DB test không trống.");
    await db.$transaction([
      db.commune.createMany({ data: communes }),
      db.site.createMany({ data: sites }),
      db.siteMilestone.createMany({ data: milestones }),
      db.siteMedia.createMany({ data: media }),
    ]);
    try { await run(fixture, url); }
    finally {
      await guard(db, testName);
      const communeIds = communes.map(c => c.id);
      // Milestones and media belong exclusively to these fixture sites and cascade on delete.
      await db.$transaction([
        db.site.deleteMany({ where: { id: { in: sites.map(s => s.id) }, communeId: { in: communeIds } } }),
        db.commune.deleteMany({ where: { id: { in: communeIds } } }),
      ]);
      if (await db.commune.count() || await db.site.count() || await db.siteMilestone.count() ||
          await db.siteMedia.count()) throw Error("Kiểm tra lại dữ liệu sau khi dọn fixture.");
    }
  } finally { await db.$disconnect(); }
}

function sample() {
  const communes = ["active", "empty", "inactive"].map(name => ({
    id: randomUUID(), name, slug: name + "-" + randomUUID(), sourceCode: randomUUID(),
    provinceName: "Test", boundaryVersion: "test", isActive: name !== "inactive",
  }));
  const ids = Array.from({ length: 23 }, () => randomUUID()).sort();
  const sites = ids.map((id, i) => ({
    id, slug: "site-" + id, communeId: communes[i < 21 ? 0 : i === 21 ? 1 : 2].id,
    name: i === 20 ? "B" : "A", introduction: i === 0 ? "Giới thiệu" : null,
    deletedAt: i === 21 ? new Date() : null,
  }));
  const siteId = sites[0].id;
  const milestones = [4, 1].map(sortOrder => ({
    id: randomUUID(), siteId, sortOrder, title: "Mốc " + sortOrder, dateLabel: null, description: null,
  }));
  const images = [randomUUID(), randomUUID()].sort();
  const media = (["PENDING", "FAILED", "DELETING", "READY", "READY", "READY", "READY"] as const)
    .map((status, i) => ({
      id: i === 4 ? images[1] : i === 5 ? images[0] : randomUUID(),
      siteId, status, mediaType: i === 3 ? "VIDEO" as const : "IMAGE" as const,
      objectKey: siteId + "/tệp " + i, mimeType: i === 3 ? "video/mp4" : "image/jpeg",
      sizeBytes: BigInt(123), displayOrder: i < 4 ? 0 : i === 6 ? 9 : 2,
      altText: i === 5 ? "Ảnh bìa" : null, lastStorageError: "private fixture metadata",
    }));
  return { communes, sites, milestones, media };
}
