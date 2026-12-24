import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { NextRequest } from "next/server";
import { withFixture } from "../auth-fixture";
import { authStore, digest, lifetime, provision, cleanup } from "../../src/modules/auth/store";
import { checkPassword } from "../../src/modules/auth/password";
import { handlers } from "../../src/modules/auth/http";
import { DevLimiter } from "../../src/modules/auth/limiter";

const secret = () => randomBytes(24).toString("base64url");

test("multiple sessions, digest, expiry, revoke and cleanup", () => withFixture(async (db, name, pass) => {
  const store = authStore(db);
  await expect(provision(db, "bootstrap", name, secret())).rejects.toThrow();
  const row = (await store.credentials())!;
  expect(await checkPassword(row.passwordHash, pass)).toBe(true);
  const a = (await store.issue(row))!;
  const b = (await store.issue(row))!;
  const c = (await store.issue(row))!;
  expect(Buffer.from(a.token, "base64url").length).toBe(32);
  expect(await db.adminSession.count()).toBe(3);
  const tokenHash = digest(a.token);
  const session = await db.adminSession.findUniqueOrThrow({ where: { tokenHash } });
  const duration = session.expiresAt.getTime() - session.createdAt.getTime();
  expect(duration).toBeGreaterThan(lifetime - 1000);
  expect(duration).toBeLessThanOrEqual(lifetime);
  expect(await store.read(tokenHash)).toEqual(a.data);
  await store.revoke(tokenHash);
  await store.revoke(tokenHash);
  expect(await store.read(tokenHash)).toBeNull();
  await db.adminSession.update({ where: { tokenHash: digest(b.token) }, data: { expiresAt: new Date(0) } });
  expect(await store.read(digest(b.token))).toBeNull();
  expect(await cleanup(db, false)).toBe(2);
  expect(await db.adminSession.count()).toBe(3);
  expect(await cleanup(db, true)).toBe(2);
  expect(await store.read(digest(c.token))).toEqual(c.data);
}));

test("recovery commits between Argon2 verification and session insert", () => withFixture(async (db, username, password) => {
  const store = authStore(db);
  const row = (await store.credentials())!;
  await store.issue(row);
  await store.issue(row);
  const replacement = secret();
  // The login handler has completed real verification when it enters issue.
  // Pause it before the transaction to force the recovery-first ordering.
  let reached = false;
  const paused = { ...store, issue: async (verified: typeof row) => {
    reached = true;
    await provision(db, "recover", username, replacement);
    return store.issue(verified);
  }};
  const origin = "https://example.test";
  const api = handlers(() => paused, new DevLimiter(), false, origin);
  const response = await api.login(new NextRequest(origin, {
    method: "POST", headers: { origin, "x-admin-request": "1", "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  }));
  expect(reached).toBe(true);
  expect(response.status).toBe(401);
  expect(response.headers.has("set-cookie")).toBe(false);
  expect(await db.adminSession.count()).toBe(2);
  expect(await db.adminSession.count({ where: { revokedAt: null } })).toBe(0);
  const current = (await store.credentials())!;
  expect(await checkPassword(current.passwordHash, password)).toBe(false);
  expect(await checkPassword(current.passwordHash, replacement)).toBe(true);
  expect(!!await store.issue(current)).toBe(true);
}));

test("simultaneous issue and recovery leave no valid old session", () => withFixture(async (db, name) => {
  const store = authStore(db);
  const old = (await store.credentials())!;
  const [issued] = await Promise.all([store.issue(old), provision(db, "recover", name, secret())]);
  if (issued) expect(await store.read(digest(issued.token))).toBeNull();
  expect(await db.adminSession.count({ where: { revokedAt: null } })).toBe(0);
}));

test("recovery rolls back both credential and session changes on failure", () => withFixture(async (db, name, pass) => {
  const store = authStore(db);
  const before = (await store.credentials())!;
  const issued = (await store.issue(before))!;
  let updated = 0;
  const failing = db.$extends({
    query: {
      adminSession: {
        async updateMany({ args, query }) {
          updated = (await query(args)).count;
          throw Error("A04 rollback probe");
        },
      },
    },
  });
  await expect(provision(failing as unknown as typeof db, "recover", name, secret()))
    .rejects.toThrow("A04 rollback probe");
  expect(updated).toBe(1);
  const after = (await store.credentials())!;
  expect(after.passwordHash === before.passwordHash).toBe(true);
  expect(await checkPassword(after.passwordHash, pass)).toBe(true);
  expect(await store.read(digest(issued.token))).toEqual(issued.data);
}));
