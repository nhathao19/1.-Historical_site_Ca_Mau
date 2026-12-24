import { expect, test } from "@playwright/test";

// No fixture, DB query or credential lookup performed by these browser checks.
test("public, server redirect and anonymous session", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nền tảng ứng dụng đã sẵn sàng" })).toBeVisible();
  const redirect = await request.get("/admin", { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  expect(redirect.headers().location).toBe("/admin/login");
  const session = await request.get("/api/admin/auth/session");
  expect(session.status()).toBe(401);
  expect(session.headers()["cache-control"]).toContain("no-store");
  expect((await session.json()).error.code).toBe("UNAUTHENTICATED");
});

test("CSRF rejected before DB, logout can be repeated", async ({ request, baseURL }) => {
  for (const action of ["login", "logout"]) {
    const response = await request.post("/api/admin/auth/" + action, { data: {} });
    expect(response.status()).toBe(403);
    expect(response.headers()["access-control-allow-origin"]).toBeUndefined();
  }
  for (let i = 0; i < 2; i++) {
    const logout = await request.post("/api/admin/auth/logout", {
      headers: { Origin: baseURL!, "X-Admin-Request": "1" }, data: {},
    });
    expect(logout.status()).toBe(204);
    expect(logout.headers()["set-cookie"]).toContain("Max-Age=0");
  }
});

for (const [width, height] of [[1280, 800], [390, 844]]) {
  test("login form " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByLabel("Tên đăng nhập")).toBeVisible();
    const password = page.locator("#password");
    await expect(password).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Hiện mật khẩu" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ẩn mật khẩu" }).click();
    await expect(password).toHaveAttribute("type", "password");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.mouse.move(0, 0);
    await page.locator("h1").click();
    await page.screenshot({ path: info.outputPath("login-" + width + ".png"), animations: "disabled" });
  });
}
test("submit through the browser and render server validation in Vietnamese", async ({ page }) => {
  await page.goto("/admin/login");
  await page.getByLabel("Tên đăng nhập").fill("   ");
  await page.locator("#password").fill("x");
  const pending = page.waitForResponse(r => r.url().endsWith("/api/admin/auth/login"));
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  expect((await pending).status()).toBe(400);
  await expect(page.locator("form").getByRole("alert")).toHaveText("Vui lòng kiểm tra thông tin đã nhập.");
  await expect(page.getByRole("button", { name: "Đăng nhập" })).toBeEnabled();
});
