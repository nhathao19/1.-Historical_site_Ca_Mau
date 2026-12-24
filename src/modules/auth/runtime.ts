import "server-only";
import { cookies } from "next/headers";
import { createClient } from "../../server/persistence/prisma";
import { authStore, type Store } from "./store";
import { authorize, cookieName, handlers } from "./http";
import { DevLimiter } from "./limiter";

const production = process.env.NODE_ENV === "production";
const shared = globalThis as typeof globalThis & { adminStore?: Store; adminLimiter?: DevLimiter };

function store() {
  const url = process.env.DATABASE_URL;
  if (!url || production) throw Error("Xác thực chưa được cấu hình.");
  return shared.adminStore ??= authStore(createClient(url));
}

export function endpoints() {
  const limiter = production ? null : (shared.adminLimiter ??= new DevLimiter());
  return handlers(store, limiter, production, process.env.APP_ORIGIN);
}

export async function currentAdmin() {
  const value = (await cookies()).get(cookieName(production))?.value;
  try { return await authorize(store, value); } catch { return null; }
}
