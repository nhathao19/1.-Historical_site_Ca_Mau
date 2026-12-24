import { expect, test } from "@playwright/test";

test("local production build blocks authentication when shared limiter is missing", async ({ request, baseURL }) => {
  const login = await request.post("/api/admin/auth/login", {
    headers: { Origin: baseURL!, "X-Admin-Request": "1" }, data: {},
  });
  expect(login.status()).toBe(503);
  expect((await login.json()).error.code).toBe("INTERNAL_ERROR");
  expect(login.headers()["cache-control"]).toContain("no-store");
  expect(login.headers()["set-cookie"]).toBeUndefined();
  const admin = await request.get("/admin", { maxRedirects: 0 });
  expect(admin.status()).toBe(307);
  expect(admin.headers().location).toBe("/admin/login");
});
