import { createClient } from "../src/server/persistence/prisma";
import { localUrl } from "./local-db";

async function run() {
  const db = createClient(localUrl());
  try {
    const [server] = await db.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      return tx.$queryRaw<{ target: boolean; version: string; tables: number }[]>`
        SELECT current_database() = 'ca_mau_a03_dev' AND current_user = 'ca_mau_dev'
          AND inet_server_addr() = '127.0.0.1'::inet AND inet_server_port() = 5432
          AND has_schema_privilege('public','CREATE') AS target,
          current_setting('server_version') AS version,
          (SELECT count(*)::int FROM pg_tables WHERE schemaname='public') AS tables`;
    });
    if (!server.target) throw Error();
    console.log("Prisma read-only OK, PostgreSQL", server.version, "public tables", server.tables);
  } finally {
    await db.$disconnect();
  }
}

run().catch(() => { console.error("Kiểm tra kết nối dev thất bại"); process.exitCode = 1; });
