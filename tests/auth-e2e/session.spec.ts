import { expect, test } from "@playwright/test";
import { require as loadTs } from "tsx/cjs/api";
import { createHash } from "node:crypto";

// Scope tsx to the fixture graph. Prisma's generated client uses import.meta.url,
// which the Playwright CommonJS transformer otherwise leaves untransformed.
const { withFixture }: typeof import("../auth-fixture") = loadTs("../auth-fixture.ts", __filename);

test("login, reload, logout, expiry, revoked, invalid and rate limit", async ({ page }) => {
  await withFixture(async (db, username, password) => {
    async function login() {
      await page.goto("/admin/login");
      await page.getByLabel("Tên đăng nhập").fill(" " + username.toUpperCase() + " ");
      await page.locator("#password").fill(password);
      const pending = page.waitForResponse(r => r.url().endsWith("/api/admin/auth/login"));
      await page.getByRole("button", { name: "Đăng nhập" }).click();
      const result = await pending;
      expect(result.status()).toBe(200);
      expect(result.headers()["cache-control"]).toContain("no-store");
      const cookie = (await page.context().cookies()).find(c => c.name === "cm-admin");
      expect(!!cookie && cookie.httpOnly && cookie.sameSite === "Lax" &&
        cookie.path === "/" && cookie.domain === "127.0.0.1" && !cookie.secure).toBe(true);
      const tokenHash = createHash("sha256").update(cookie!.value).digest("hex");
      const saved = await db.adminSession.findUniqueOrThrow({
        where: { tokenHash }, select: { expiresAt: true, revokedAt: true },
      });
      expect(saved.revokedAt).toBeNull();
      const setCookie = (await result.headerValue("set-cookie")) ?? "";
      expect(setCookie.includes("Expires=" + saved.expiresAt.toUTCString())).toBe(true);
      // Check the exact server deadline above. Edge's stored expiry can include
      // a fractional second even when the wire value is a whole second.
      expect(Math.abs(saved.expiresAt.getTime() - cookie!.expires * 1000)).toBeLessThan(2000);
      const expected = { data: { admin: { id: "primary", username }, expiresAt: saved.expiresAt.toISOString() } };
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole("heading", { name: "Quản trị" })).toBeVisible();
      return expected;
    }
    const expected = await login();
    await page.reload();
    const session = await page.request.get("/api/admin/auth/session");
    expect(session.status()).toBe(200);
    expect(await session.json()).toEqual(expected);
    expect(session.headers()["set-cookie"]).toBeUndefined();
    const blocked = await page.request.post("/api/admin/auth/logout", {
      headers: { Origin: "https://example.invalid", "X-Admin-Request": "1" }, data: {},
    });
    expect(blocked.status()).toBe(403);
    expect((await page.request.get("/api/admin/auth/session")).status()).toBe(200);
    expect(await page.evaluate(() => document.cookie.includes("cm-admin"))).toBe(false);
    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect((await page.context().cookies()).some(c => c.name === "cm-admin")).toBe(false);
    expect(await db.adminSession.count({ where: { revokedAt: null } })).toBe(0);
    await login();
    await db.adminSession.updateMany({ where: { revokedAt: null }, data: { expiresAt: new Date(0) } });
    expect((await page.request.get("/api/admin/auth/session")).status()).toBe(401);
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await login();
    await db.adminSession.updateMany({ where: { revokedAt: null }, data: { revokedAt: new Date() } });
    expect((await page.request.get("/api/admin/auth/session")).status()).toBe(401);
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel("Tên đăng nhập").fill(username);
    await page.locator("#password").fill(password + "x");
    for (let attempt = 1; attempt <= 6; attempt++) {
      const pending = page.waitForResponse(r => r.url().endsWith("/api/admin/auth/login"));
      await page.getByRole("button", { name: "Đăng nhập" }).click();
      const result = await pending;
      expect(result.status()).toBe(attempt === 6 ? 429 : 401);
      if (attempt === 6) expect(Number(result.headers()["retry-after"])).toBeGreaterThan(0);
    }
    await expect(page.locator("form").getByRole("alert")).toContainText("Thử lại sau");
  });
});

test("login and session JSON disclose only the public fields", async ({ request, baseURL }) => {
  await withFixture(async (db, username, password) => {
    // Read the body via the API client so navigation cannot discard it on redirect.
    const headers = { Origin: baseURL!, "X-Admin-Request": "1" };
    const result = await request.post("/api/admin/auth/login", { headers, data: { username, password } });
    expect(result.status()).toBe(200);
    const saved = await db.adminSession.findFirstOrThrow({ select: { expiresAt: true } });
    const expected = { data: { admin: { id: "primary", username }, expiresAt: saved.expiresAt.toISOString() } };
    expect(await result.json()).toEqual(expected);
    const session = await request.get("/api/admin/auth/session");
    expect(session.status()).toBe(200);
    expect(await session.json()).toEqual(expected);
    for (let i = 0; i < 2; i++) {
      const logout = await request.post("/api/admin/auth/logout", { headers, data: {} });
      expect(logout.status()).toBe(204);
    }
    expect((await request.get("/api/admin/auth/session")).status()).toBe(401);
  });
});
