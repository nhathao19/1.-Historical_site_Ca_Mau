import { randomBytes, randomUUID } from "node:crypto";
import { guard, targetUrl, testName } from "../scripts/auth-target";
import { createClient } from "../src/server/persistence/prisma";
import { provision } from "../src/modules/auth/store";

export async function withFixture(run: (db: ReturnType<typeof createClient>, name: string, pass: string) => Promise<void>) {
  const db = createClient(targetUrl(testName));
  const name = "fixture-" + randomUUID();
  const pass = randomBytes(32).toString("base64url");
  try {
    await guard(db, testName);
    if (await db.admin.count() || await db.commune.count()) throw Error("DB test không trống.");
    await provision(db, "bootstrap", name, pass);
    try { await run(db, name, pass); }
    finally {
      await guard(db, testName);
      const removed = await db.admin.deleteMany({ where: { id: "primary", username: name } });
      if (removed.count !== 1) throw Error("Cần kiểm tra fixture.");
    }
  } catch (error) {
    // Report test line numbers only. Driver messages can include credentials or cookies.
    const locations = error instanceof Error
      ? error.stack?.match(/session\.(?:spec|test)\.ts:\d+:\d+/g) : null;
    throw Error("Không hoàn tất ca kiểm thử A-04. " + (locations?.join(", ") ?? "Kiểm tra DB test và fixture."));
  } finally { await db.$disconnect(); }
}
