import { localUrl } from "./local-db";
import type { PrismaClient } from "../src/generated/prisma/client";

export const testName = "ca_mau_a04_test";
export const devName = "ca_mau_a03_dev";
type Target = typeof testName | typeof devName;

export function targetUrl(target: Target) {
  // Reuse only the local role credentials. Never pass the dev URL to a test client.
  if (target !== testName && target !== devName) throw Error("Đích bị từ chối.");
  const url = new URL(localUrl());
  url.pathname = "/" + target;
  return url.href;
}

export async function guard(db: PrismaClient, target: Target) {
  const [row] = await db.$queryRaw<{ ok: boolean }[]>`
    SELECT current_database() = ${target} AND current_user = 'ca_mau_dev'
      AND inet_server_addr() = '127.0.0.1'::inet AND inet_server_port() = 5432
      AND current_schema() = 'public'
      AND (SELECT datdba = current_user::regrole FROM pg_database WHERE datname = current_database()) AS ok`;
  if (process.env.NODE_ENV === "production" || (target !== testName && target !== devName) ||
      row?.ok !== true) throw Error("Sai máy chủ, DB hoặc chủ sở hữu.");
}

export function parseCommand(args: string[]) {
  const [action, target, flag] = args;
  if (args.length > 3 || !["--dry-run", "--apply", undefined].includes(flag) ||
      (target !== testName && target !== devName) ||
      (action !== "bootstrap" && action !== "recover" && action !== "cleanup")) {
    throw Error("Lệnh hoặc DB không hợp lệ.");
  }
  return { action, target, apply: flag === "--apply" } as const;
}
