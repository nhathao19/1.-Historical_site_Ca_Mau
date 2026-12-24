import assert from "node:assert/strict";
import type { Commune, Prisma, PrismaClient } from "../../generated/prisma/client";
import { validateSnapshot, type Snapshot, version } from "./boundary-validation";

export function planImport(rows: Snapshot, existing: Commune[]) {
  const expected = new Set(rows.map(row => row.sourceCode));
  const byCode = new Map(existing.map(row => [row.sourceCode, row]));
  for (const row of existing) {
    assert(expected.has(row.sourceCode) && row.boundaryVersion === version &&
      row.provinceName === "Cà Mau", "DB có mã, tỉnh hoặc phiên bản ngoài snapshot");
  }
  const slugs = new Set(existing.map(row => row.slug));
  return rows.map(row => {
    const current = byCode.get(row.sourceCode);
    if (current) return { ...row, slug: current.slug };
    const slug = slugs.has(row.slug) ? row.slug + "-" + row.sourceCode : row.slug;
    assert(!slugs.has(slug), "Xung đột slug " + slug);
    slugs.add(slug);
    return { ...row, slug };
  });
}

export async function verifyCommunes(db: Prisma.TransactionClient, rows = validateSnapshot()) {
  const stored = await db.commune.findMany({ orderBy: { sourceCode: "asc" } });
  assert(stored.length === 64, "DB không đủ 64 đơn vị");
  const actual = new Map(stored.map(row => [row.sourceCode, row]));
  for (const row of rows) {
    const found = actual.get(row.sourceCode);
    assert(found && found.name === row.name && found.isActive && found.slug &&
      found.provinceName === row.provinceName && found.boundaryVersion === version, "DB lệch snapshot " + row.sourceCode);
  }
  return stored;
}

export async function importCommunes(db: PrismaClient) {
  const rows = validateSnapshot();
  return db.$transaction(async tx => {
    const existing = await tx.commune.findMany();
    const plan = planImport(rows, existing);
    const previous = new Map(existing.map(row => [row.sourceCode, row]));
    for (const row of plan) {
      // planImport has already checked province and version and preserved existing slugs.
      const old = previous.get(row.sourceCode);
      if (old?.name === row.name && old.isActive === row.isActive) continue;
      const { sourceCode, name, provinceName, boundaryVersion, isActive } = row;
      await tx.commune.upsert({
        where: { sourceCode },
        create: row,
        update: { name, provinceName, boundaryVersion, isActive },
      });
    }
    const stored = await verifyCommunes(tx, plan);
    const byCode = new Map(stored.map(row => [row.sourceCode, row]));
    for (const old of existing) {
      const row = byCode.get(old.sourceCode);
      assert(row?.id === old.id && row.slug === old.slug, "UUID hoặc slug thay đổi");
    }
    return stored;
  }, { isolationLevel: "Serializable", timeout: 30000 });
}
