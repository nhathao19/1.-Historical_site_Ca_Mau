import { guard, targetUrl, testName } from "./auth-target";
import { createClient } from "../src/server/persistence/prisma";
import { seedOriginals } from "../src/modules/traditions/service";
import { originals } from "../src/modules/traditions/content";
import { editionInput } from "../src/modules/traditions/input";

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || (args.length === 1 && args[0] === "--dry-run")) {
    console.log("Xem trước ngoại tuyến", originals.map(o => editionInput(o).slug));
    return;
  }
  if (args.length !== 1 || args[0] !== "--apply-test") throw Error();
  const db = createClient(targetUrl(testName));
  try {
    await guard(db, testName);
    console.log("Đã thêm vào DB test", (await seedOriginals(db)).count);
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error("Dừng nhập chuyên đề. Kiểm tra tham số và DB test."); process.exitCode = 1; });
