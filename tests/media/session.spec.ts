import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { require as loadTs } from "tsx/cjs/api";

const { withFixture }: typeof import("../auth-fixture") = loadTs("../auth-fixture.ts", __filename);
const { withCommunes }: typeof import("../admin-sites/fixture") = loadTs("../admin-sites/fixture.ts", __filename);
const signing = process.env.A054_OFFLINE_SIGN === "1";

test(signing ? "offline signing only, never follow PUT" : "media HTTP, storage unavailable", async ({ request, baseURL }) => {
  const root = "/api/admin/media/";
  const intents = root + "upload-intents";
  const headers = { Origin: baseURL!, "X-Admin-Request": "1", "Content-Type": "application/json" };
  const unknown = root + randomUUID();
  const routes = [["POST", intents], ["POST", unknown + "/complete"], ["PATCH", unknown], ["DELETE", unknown]];

  async function call(method: string, path: string, status: number, data = {}, origin = baseURL!) {
    const res = await request.fetch(path, { method, headers: { ...headers, Origin: origin }, data });
    expect(res.status()).toBe(status);
    expect(res.headers()["cache-control"]).toContain("private");
    expect(res.headers()["cache-control"]).toContain("no-store");
    const raw = await res.text();
    expect(/"objectKey"|"passwordHash"|"tokenHash"|"lastStorageError"|"cleanupAttemptCount"|secretAccessKey/i.test(raw)).toBe(false);
    if (status !== 201) expect(/X-Amz-|uploadUrl/i.test(raw)).toBe(false);
    const result = JSON.parse(raw);
    if (status >= 400) expect(result.error.message).toBeTruthy();
    return result;
  }
  for (const [method, path] of routes) await call(method, path, 401);
  await withFixture(async (db, username, password) => {
    const login = await request.post("/api/admin/auth/login", { headers, data: { username, password } });
    expect(login.status()).toBe(200);
    for (const [method, path] of routes) await call(method, path, 403, {}, "https://wrong.invalid");
    await call("POST", unknown + "/complete", 404);
    await call("POST", intents, 413, { fileName: "x".repeat(8200) });
    await withCommunes(db, async ([communeId], prefix) => {
      const { id: siteId } = await db.site.create({ data: { name: prefix, slug: prefix, communeId } });
      const data = { siteId, fileName: "private-name.jpg", mimeType: "image/jpeg", sizeBytes: 25, mediaType: "IMAGE" };
      await call("POST", intents, 415, { ...data, mimeType: "image/svg+xml" });
      await call("POST", intents, 413, { ...data, sizeBytes: 10485761 });
      await call("POST", intents, 400, { ...data, objectKey: "bad" });
      const visible = async () => (await (await request.get("/api/sites/" + prefix)).json()).data.media;
      if (signing) {
        // No HEAD, DELETE or upload with credentials configured, even random test credentials.
        const intent = (await call("POST", intents, 201, data)).data;
        expect(intent.method).toBe("PUT");
        expect(intent.requiredHeaders).toEqual({ "Content-Type": data.mimeType, "If-None-Match": "*" });
        const row = await db.siteMedia.findUniqueOrThrow({ where: { id: intent.mediaId } });
        expect(row.status).toBe("PENDING");
        expect(row.objectKey.includes(data.fileName)).toBe(false);
        expect(Date.parse(intent.expiresAt) - row.createdAt.getTime()).toBe(300000);
        const url = new URL(intent.uploadUrl);
        expect(url.pathname === "/offline-test/" + row.objectKey).toBe(true);
        expect(url.searchParams.get("X-Amz-SignedHeaders")?.includes("if-none-match")).toBe(true);
        expect(await visible()).toEqual([]);
        return;
      }
      expect((await call("POST", intents, 503, data)).error.code).toBe("STORAGE_UNAVAILABLE");
      expect(await db.siteMedia.count({ where: { siteId } })).toBe(0);
      const { id } = await db.siteMedia.create({ data: {
        siteId, objectKey: "media/" + randomUUID(), mediaType: "IMAGE", displayOrder: 0, status: "PENDING",
        mimeType: data.mimeType, sizeBytes: BigInt(data.sizeBytes), createdAt: new Date(Date.now() - 600000),
      } });
      const path = root + id;
      await call("POST", path + "/complete", 400, { sizeBytes: 1 });
      await call("POST", path + "/complete", 503);
      await call("PATCH", path, 409, { displayOrder: 1 });
      expect(await visible()).toEqual([]);
      // Simulate a previously verified row, HEAD transitions are exercised with the injected DB fake.
      await db.siteMedia.update({ where: { id }, data: { status: "READY" } });
      expect((await call("POST", path + "/complete", 200)).data.status).toBe("READY");
      expect((await call("PATCH", path, 200, { displayOrder: 1, altText: "Ảnh" })).data.altText).toBe("Ảnh");
      expect((await visible())[0].altText).toBe("Ảnh");
      expect((await call("DELETE", path, 202)).data.status).toBe("PENDING");
      expect(await visible()).toEqual([]);
      await call("DELETE", path, 202);
      await call("POST", path + "/complete", 409);
      expect((await db.siteMedia.findUniqueOrThrow({ where: { id } })).cleanupAttemptCount).toBe(2);
    });
    expect((await request.post("/api/admin/auth/logout", { headers, data: {} })).status()).toBe(204);
  });
});
