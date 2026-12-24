import { AssertionError } from "node:assert";
import { validateSnapshot, version } from "../src/modules/communes/boundary-validation";
import { importCommunes, verifyCommunes } from "../src/modules/communes/commune-import";
import { createClient } from "../src/server/persistence/prisma";
import { localUrl } from "./local-db";

async function main(command: string) {
  if (command === "validate") {
    const rows = validateSnapshot();
    console.log(version, rows.length, "mã và tên khớp CSV, 55 xã, 9 phường, 88 phần, SHA-256 OK");
    return;
  }
  if (command !== "import" && command !== "verify") throw Error();
  const db = createClient(localUrl());
  try {
    const rows = command === "import" ? await importCommunes(db) : await verifyCommunes(db);
    console.log(command, version, rows.length, "Commune active OK");
  } finally {
    await db.$disconnect();
  }
}

main(process.argv[2]).catch(error => {
  console.error(error instanceof AssertionError ? error.message : "Lỗi đọc dữ liệu hoặc PostgreSQL dev. Kiểm tra db:preflight và migration.");
  process.exitCode = 1;
});
