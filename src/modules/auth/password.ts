import { randomBytes } from "node:crypto";
import { hash, verify, argon2id } from "argon2";

const cost = { type: argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 } as const;
export const maxHashJobs = 2;
export class HashBusy extends Error {}

// Share a bounded work budget across Next development module reloads.
const state = globalThis as typeof globalThis & { authWork?: { running: number; dummy?: Promise<string> } };
const work = state.authWork ??= { running: 0 } as NonNullable<typeof state.authWork>;

async function bounded<T>(job: () => Promise<T>) {
  if (work.running >= maxHashJobs) throw new HashBusy();
  work.running++;
  try { return await job(); } finally { work.running--; }
}

function validText(s: string) {
  return !/[\uD800-\uDFFF]/u.test(s);
}

export function canonical(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.trim().toLowerCase();
  return name && validText(name) && !name.includes("\0") && [...name].length <= 100 ? name : null;
}

export function loginPassword(value: unknown): value is string {
  return typeof value === "string" && validText(value) && !!value && [...value].length <= 128;
}

export function newHash(password: string) {
  if (!loginPassword(password) || [...password].length < 15) throw Error("Mật khẩu cần 15–128 ký tự.");
  return bounded(() => hash(password, cost));
}

export function checkPassword(encoded: string | undefined, password: string) {
  return bounded(async () => {
    // Warm the dummy on either path so even the first request pays the same setup cost.
    const dummy = await (work.dummy ??= hash(randomBytes(32), cost));
    const ok = await verify(encoded ?? dummy, password);
    return !!encoded && ok;
  });
}
