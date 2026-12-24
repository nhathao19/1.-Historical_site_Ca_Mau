import { randomUUID } from "node:crypto";
import type { PrismaClient } from "../../src/generated/prisma/client";
import { guard, testName } from "../../scripts/auth-target";

export async function withCommunes(db: PrismaClient, run: (ids: string[], prefix: string) => Promise<void>) {
  await guard(db, testName);
  if (await db.commune.count()) throw Error("DB test có dữ liệu địa bàn.");
  const prefix = "test-" + randomUUID();
  const ids = [randomUUID(), randomUUID(), randomUUID()];
  await db.commune.createMany({
    data: ids.map((id, i) => ({
      id, name: prefix + i, sourceCode: prefix + i, slug: prefix + i,
      provinceName: "Test", boundaryVersion: "test", isActive: i !== 2,
    })),
  });
  try { await run(ids, prefix); }
  finally {
    await guard(db, testName);
    await db.$transaction([
      db.site.deleteMany({ where: { communeId: { in: ids }, slug: { startsWith: prefix } } }),
      db.commune.deleteMany({ where: { id: { in: ids }, slug: { startsWith: prefix } } }),
    ]);
    if (await db.commune.count() || await db.site.count() || await db.siteMilestone.count() ||
        await db.siteMedia.count()) throw Error("Cần kiểm tra fixture A-05.3.");
  }
}
