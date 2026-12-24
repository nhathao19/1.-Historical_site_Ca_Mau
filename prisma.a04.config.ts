import { defineConfig } from "prisma/config";
import { targetUrl, testName } from "./scripts/auth-target";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: targetUrl(testName) },
});
