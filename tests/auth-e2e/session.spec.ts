import { expect, test } from "@playwright/test";
import { withFixture } from "../auth-fixture";

test("login, reload, logout, expiry, revoked, invalid and rate limit", async ({ page }) => {
  await withFixture(async (db, username, password) => {
    async function login() {
      await page.goto("/admin/login");
      await page.getByLabel("Tên đăng nhập").fill(" " + username.toUpperCase() + " ");
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Đăng nhập" }).click();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.getByRole("heading", { name: "Quản trị" })).toBeVisible();
    }
    await login();
    await page.reload();
    const session = await page.request.get("/api/admin/auth/session");
    expect(session.status()).toBe(200);
    expect((await session.json()).data.admin.username === username).toBe(true);
    expect(await page.evaluate(() => document.cookie.includes("cm-admin"))).toBe(false);
    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect(await db.adminSession.count({ where: { revokedAt: null } })).toBe(0);
    await login();
    await db.adminSession.updateMany({ where: { revokedAt: null }, data: { expiresAt: new Date(0) } });
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await login();
    await db.adminSession.updateMany({ where: { revokedAt: null }, data: { revokedAt: new Date() } });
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
