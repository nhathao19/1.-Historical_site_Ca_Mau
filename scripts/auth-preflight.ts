import { createClient } from "../src/server/persistence/prisma";
import { guard, targetUrl, testName } from "./auth-target";

async function preflight() {
  const db = createClient(targetUrl(testName));
  try {
    await guard(db, testName);
    const tables = await db.$queryRaw<{ name: string }[]>`
      SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'`;
    if (tables.length) {
      const expected = ["_prisma_migrations","Admin","AdminSession","Commune","Site","SiteMedia","SiteMilestone"];
      if (tables.some(t => t.name === "TraditionArticle")) {
        expected.push("TraditionArticle");
        if (await db.traditionArticle.count()) throw Error();
      }
      if (tables.length !== expected.length || tables.some(x => !expected.includes(x.name)) ||
          await db.admin.count() || await db.commune.count()) throw Error();
    }
    console.log("Đã xác minh DB độc lập", testName);
  } finally { await db.$disconnect(); }
}
preflight().catch(() => {
  console.error("Dừng. Cần ca_mau_a04_test cục bộ trống do ca_mau_dev sở hữu hoặc DB test sạch đã migrate.");
  process.exitCode = 1;
});
