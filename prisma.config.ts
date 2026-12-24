import { defineConfig } from "prisma/config";
import { localUrl } from "./scripts/local-db";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: localUrl() },
});
