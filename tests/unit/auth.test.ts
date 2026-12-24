import { randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { expect, test, vi } from "vitest";
import { guard, parseCommand, testName } from "../../scripts/auth-target";
import { canonical, checkPassword, HashBusy, newHash } from "../../src/modules/auth/password";
import { DevLimiter } from "../../src/modules/auth/limiter";
import { handlers, sameOrigin } from "../../src/modules/auth/http";
import { authStore, digest, lifetime, type Store } from "../../src/modules/auth/store";
import type { PrismaClient } from "../../src/generated/prisma/client";

const origin = "https://example.test";
const headers = { origin, "content-type": "application/json", "x-admin-request": "1" };
const random = () => randomBytes(24).toString("base64url");
function request(body: unknown, extra = {}) {
  return new NextRequest(origin, { method: "POST", headers: { ...headers, ...extra }, body: JSON.stringify(body) });
}

test("canonical username and unchanged Unicode passphrase, Argon2id cost and dummy", async () => {
  expect(canonical("  ĐẤT MŨI  ")).toBe("đất mũi");
  expect(canonical("İ".repeat(51))).toBeNull();
  expect(canonical("   ")).toBeNull();
  expect(canonical("a".repeat(100))).toHaveLength(100);
  expect(() => newHash("a".repeat(14))).toThrow();
  expect(() => newHash("a".repeat(129))).toThrow();
  const pw = " " + random() + " ";
  const encoded = await newHash(pw);
  expect(encoded.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
  expect(await checkPassword(encoded, pw)).toBe(true);
  expect(await checkPassword(encoded, pw.trim())).toBe(false);
  expect(await checkPassword(undefined, pw)).toBe(false);
});

test("bounded memory for simultaneous hashes", async () => {
  const jobs = [newHash(random()), newHash(random())];
  await expect(newHash(random())).rejects.toBeInstanceOf(HashBusy);
  await Promise.all(jobs);
});

test("CSRF exact origin, strict fallback only when absent, header and JSON", () => {
  const ref = { "content-type": "application/json; charset=utf-8", "x-admin-request": "1", referer: origin + "/admin" };
  expect(sameOrigin(new Headers(headers), origin)).toBe(true);
  expect(sameOrigin(new Headers(ref), origin)).toBe(true);
  expect(sameOrigin(new Headers(headers), undefined)).toBe(false);
  expect(sameOrigin(new Headers(headers), origin + "/")).toBe(false);
  for (const bad of ["null", "", origin + "/", origin + ".invalid", "garbage", "http://example.test"]) {
    expect(sameOrigin(new Headers({ ...ref, origin: bad, host: bad, "x-forwarded-host": bad }), origin)).toBe(false);
  }
  for (const bad of ["", "null", "https:example.test", "https://a@example.test", origin + "/bad%xx", origin + ".invalid"]) {
    expect(sameOrigin(new Headers({ ...ref, referer: bad }), origin)).toBe(false);
  }
  for (const bad of [{ "content-type": "text/plain" }, { "x-admin-request": "" }]) {
    expect(sameOrigin(new Headers({ ...headers, ...bad }), origin)).toBe(false);
  }
});

test("failure windows, reservations, release, spoof resistance and cooldown cap", () => {
  let now = 0;
  const limiter = new DevLimiter(() => now);
  const reserve = (ip: string, user: string) => {
    const slot = limiter.reserve(ip, user);
    if (!("finish" in slot)) throw Error("Unexpected throttle");
    return slot;
  };
  const pending = Array.from({ length: 5 }, () => reserve("a", "u"));
  expect(limiter.reserve("a", "u")).toEqual({ retry: 1 });
  pending.forEach(s => s.finish(false));
  for (let i = 0; i < 20; i++) reserve("a", String(i % 4)).finish(true);
  expect(limiter.reserve("a", "new")).toEqual({ retry: 900 });
  expect(limiter.reserve("b", "0")).toEqual({ retry: 1 });
  for (let i = 0; i < 7; i++) {
    now += 60000;
    reserve("other" + i, "0").finish(true);
  }
  expect(limiter.reserve("z", "0")).toEqual({ retry: 60 });
  now += 900000;
  reserve("a", "0").finish(false);
  const small = new DevLimiter(() => now, 3);
  small.reserve("a", "b");
  expect(small.reserve("a", "c")).toEqual({ retry: 60 });
});

test("IP headers cannot bypass 5 failures, response indistinguishable, limit precedes DB", async () => {
  const passwordHash = await newHash(random());
  const credentials = vi.fn(async () => ({ username: "test", passwordHash }));
  const api = handlers(() => ({ credentials } as unknown as Store), new DevLimiter(() => 0), false, origin);
  const wrong = async (username: string, i: number) => api.login(request({ username, password: random() },
    { "x-forwarded-for": "192.0.2." + i, "x-real-ip": "192.0.2." + i }));
  const unknown = await wrong("other", 0);
  const message = await unknown.text();
  expect(unknown.status).toBe(401);
  expect(JSON.parse(message).error.code).toBe("INVALID_CREDENTIALS");
  for (let i = 1; i <= 5; i++) {
    const res = await wrong(i % 2 ? " Test " : "test", i);
    expect(res.status).toBe(401);
    expect(await res.text()).toBe(message);
  }
  const blocked = await wrong("test", 6);
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get("retry-after")).toBe("900");
  expect((await blocked.json()).error.code).toBe("RATE_LIMITED");
  expect(credentials).toHaveBeenCalledTimes(6);
});

test("body limit counts bytes before hashing, unavailable production is closed", async () => {
  const store = vi.fn((): Store => { throw Error(); });
  const api = handlers(store, new DevLimiter(), false, origin);
  expect((await api.login(request({ username: "a", password: "ế".repeat(1500) }))).status).toBe(400);
  expect((await api.login(request({}, { origin: "null" }))).status).toBe(403);
  expect((await api.logout(request({}, { "x-admin-request": "" }))).status).toBe(403);
  const prod = handlers(store, null, true, origin);
  const result = await prod.login(request({ username: "a", password: random() }));
  expect(result.status).toBe(503);
  expect(result.headers.has("set-cookie")).toBe(false);
  expect(store).not.toHaveBeenCalled();
});

test("production cookie attributes, minimal JSON, no token leakage, session and logout", async () => {
  const password = random();
  const token = randomBytes(32).toString("base64url");
  const username = "fixture";
  const data = { admin: { id: "primary", username }, expiresAt: new Date(Date.now() + lifetime) };
  const passwordHash = await newHash(password);
  let revoked = false;
  const store: Store = {
    credentials: async () => ({ username, passwordHash }),
    issue: async () => ({ data, token }),
    read: async key => !revoked && key === digest(token) ? data : null,
    revoke: async key => { revoked ||= key === digest(token); },
  };
  const api = handlers(() => store, new DevLimiter(), true, origin);
  const response = await api.login(request({ username, password }));
  const header = response.headers.get("set-cookie")!;
  expect(header.startsWith("__Host-cm-admin=" + token + ";")).toBe(true);
  for (const part of ["HttpOnly", "Secure", "SameSite=lax", "Path=/", "Expires=" + data.expiresAt.toUTCString()]) {
    expect(header.includes(part)).toBe(true);
  }
  expect(header.includes("Domain")).toBe(false);
  expect(response.status).toBe(200);
  const logged = () => request({}, { cookie: "__Host-cm-admin=" + token });
  for (const result of [response, await api.session(logged())]) {
    expect(result.headers.get("cache-control")).toContain("no-store");
    expect(await result.json()).toEqual(JSON.parse(JSON.stringify({ data })));
  }
  for (let i = 0; i < 2; i++) {
    const res = await api.logout(logged());
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")?.includes("Max-Age=0")).toBe(true);
  }
  expect((await api.session(logged())).status).toBe(401);
});

test("expiry, revocation and password change invalidate sessions without sliding", async () => {
  const row = { admin: { id: "primary", username: "fixture", passwordChangedAt: new Date(0) },
    createdAt: new Date(1), expiresAt: new Date(Date.now() + lifetime), revokedAt: null as Date | null };
  const store = authStore({ adminSession: { findUnique: async () => row } } as unknown as PrismaClient);
  expect((await store.read("test"))?.expiresAt).toEqual(row.expiresAt);
  row.revokedAt = new Date();
  expect(await store.read("test")).toBeNull();
  row.revokedAt = null;
  row.admin.passwordChangedAt = new Date(2);
  expect(await store.read("test")).toBeNull();
  row.admin.passwordChangedAt = new Date(0);
  row.expiresAt = new Date();
  expect(await store.read("test")).toBeNull();
});

test("after recovery a previously verified hash cannot insert a session under the lock", async () => {
  const created = vi.fn();
  const lock = vi.fn();
  const verified = { username: "fixture", passwordHash: random() };
  const tx = { $queryRaw: lock, admin: { findUnique: async () => ({ ...verified, passwordHash: random() }) },
    adminSession: { create: created } };
  const db = { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) } as unknown as PrismaClient;
  expect(await authStore(db).issue(verified)).toBeNull();
  expect(lock).toHaveBeenCalledOnce();
  expect(created).not.toHaveBeenCalled();
});

test("CLI dry-run by default, cleanup refuses invalid targets and database mismatch", async () => {
  expect(parseCommand(["cleanup", testName]).apply).toBe(false);
  for (const args of [["cleanup", "production"], ["cleanup", "ca_mau_a03_shadow", "--apply"],
    ["bootstrap", testName, "--password"], ["recover", testName, "--apply", "extra"]]) {
    expect(() => parseCommand(args)).toThrow();
  }
  const wrong = { $queryRaw: async () => [{ ok: false }] } as unknown as PrismaClient;
  await expect(guard(wrong, testName)).rejects.toThrow();
});
test("successful issue persists only a digest with the absolute cookie deadline", async () => {
  const row = { username: "fixture", passwordHash: await newHash(random()) };
  let saved: { tokenHash: string; expiresAt: Date; createdAt: Date } | undefined;
  const tx = {
    $queryRaw: vi.fn(), admin: { findUnique: async () => row },
    adminSession: { create: async ({ data }: { data: typeof saved }) => { saved = data; } },
  };
  const db = { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) } as unknown as PrismaClient;
  const result = (await authStore(db).issue(row))!;
  expect(Buffer.from(result.token, "base64url").length).toBe(32);
  expect(saved?.tokenHash === digest(result.token)).toBe(true);
  expect(JSON.stringify(saved).includes(result.token)).toBe(false);
  expect(saved?.expiresAt).toEqual(result.data.expiresAt);
  const duration = saved!.expiresAt.getTime() - saved!.createdAt.getTime();
  expect(duration).toBeGreaterThan(lifetime - 1000);
  expect(duration).toBeLessThanOrEqual(lifetime);
});
