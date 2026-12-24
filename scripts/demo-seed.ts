import { AssertionError } from "node:assert";
import { createClient } from "../src/server/persistence/prisma";
import { verifyCommunes } from "../src/modules/communes/commune-import";
import { validateSnapshot } from "../src/modules/communes/boundary-validation";
import { localUrl } from "./local-db";
import { devName, guard } from "./auth-target";
import { DemoError, entries, planDemo } from "./demo-data";

async function main(args: string[]) {
  const [mode = "--dry-run"] = args;
  if (args.length > 1 || !["--dry-run", "--apply"].includes(mode)) throw new DemoError("Chỉ nhận --dry-run hoặc --apply.");
  const apply = mode === "--apply";
  const db = createClient(localUrl());
  try {
    await guard(db, devName);
    const snapshot = validateSnapshot();
    const plan = await db.$transaction(async tx => {
      const slugs = entries.map(e => e.slug).sort();
      if (!apply) {
        await tx.$executeRaw`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;
      } else {
        // Serialize competing seeds even when a slug has no row yet. Acquire locks in the same order.
        for (const slug of slugs) {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${slug}, 0))`;
        }
        await tx.$queryRaw`SELECT id FROM "Commune" ORDER BY id FOR SHARE`;
        for (const slug of slugs) {
          await tx.$queryRaw`SELECT id FROM "Site" WHERE slug = ${slug} FOR UPDATE`;
        }
      }
      const areas = await verifyCommunes(tx, snapshot);
      // Include soft-deleted records. A slug stays reserved even after deletion.
      const existing = await tx.site.findMany({
        where: { slug: { in: slugs } }, select: { slug: true, communeId: true },
      });
      const rows = planDemo(areas, existing);
      for (const { entry, communeId, skip } of rows) {
        if (!apply || skip) continue;
        const { name, slug, introduction, address, dates, value, sources } = entry;
        await tx.site.create({ data: {
          communeId, name, slug, introduction, address,
          educationalValue: [value, "", "Nguồn tham khảo", ...sources].join("\n"),
          milestones: { create: dates.map(([dateLabel, title], sortOrder) => ({ dateLabel, title, sortOrder })) },
        }, select: { id: true } });
      }
      return rows;
    }, { timeout: 15000 });
    const skipped = plan.filter(r => r.skip).length;
    for (const { entry, skip } of plan) console.log(skip ? "SKIP" : apply ? "CREATED" : "WOULD_CREATE", entry.sourceCode, entry.slug);
    console.log(mode, "created", apply ? plan.length - skipped : 0, "skipped", skipped, "communes", 64);
  } finally { await db.$disconnect(); }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof DemoError || error instanceof AssertionError ? error.message :
    "Không hoàn tất nạp demo. Kiểm tra DB dev cục bộ, chủ sở hữu và xung đột ghi trước khi chạy lại dry-run.");
  process.exitCode = 1;
});
