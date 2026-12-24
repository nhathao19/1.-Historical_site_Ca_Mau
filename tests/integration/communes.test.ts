import { afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { localUrl } from "../../scripts/local-db";
import { createClient } from "../../src/server/persistence/prisma";
import { importCommunes, verifyCommunes } from "../../src/modules/communes/commune-import";

const db = createClient(localUrl());
afterAll(() => db.$disconnect());

it("imports twice and preserves all identities and the Site relation", async () => {
  const before = await db.commune.count();
  const first = await importCommunes(db);
  const communeId = first.find(row => row.sourceCode === "32248")!.id;
  const site = await db.site.create({ data: {
    name: "[A-03 TEST] Đất Mũi", slug: "a03-test-" + randomUUID(), communeId,
  } });
  try {
    const second = await importCommunes(db);
    const identity = ({ id, sourceCode, slug }: typeof first[number]) => ({ id, sourceCode, slug });
    expect(second.map(identity)).toEqual(first.map(identity));
    expect(second).toEqual(first);
    expect(await db.site.findUniqueOrThrow({ where: { id: site.id } })).toMatchObject({ communeId });
    expect(await verifyCommunes(db)).toHaveLength(64);
    console.log("Commune", before, "->", first.length, "->", second.length, "UUID/slug 64/64. Site FK 32248 preserved");
  } finally {
    await db.site.delete({ where: { id: site.id, slug: site.slug } });
  }
}, 60000);

it("rolls back the first writes when a later upsert fails", async () => {
  const before = await verifyCommunes(db);
  let attempts = 0;
  const failing = db.$extends({
    query: {
      commune: {
        // Simulate an out-of-date read so three real upserts are attempted.
        async findMany({ args, query }) {
          const rows = await query(args);
          return rows.map(row => ({ ...row, name: "[stale]" }));
        },
        async upsert({ args, query }) {
          if (++attempts === 3) throw Error("A03 rollback");
          args.update.name = "[A03 rollback probe]";
          return query(args);
        },
      },
    },
  });
  // Prisma's extended client omits $extends but retains the same interactive transaction API.
  await expect(importCommunes(failing as unknown as typeof db)).rejects.toThrow("A03 rollback");
  expect(attempts).toBe(3);
  expect(await verifyCommunes(db)).toEqual(before);
}, 30000);
