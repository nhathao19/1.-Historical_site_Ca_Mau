import { expect, test } from "@playwright/test";
import { require as loadTs } from "tsx/cjs/api";

// Use the same scoped Prisma loader and isolated account fixture as the A-04 tests.
const { withFixture }: typeof import("../auth-fixture") = loadTs("../auth-fixture.ts", __filename);
const { withCommunes }: typeof import("./fixture") = loadTs("./fixture.ts", __filename);

test("admin CRUD and immediate visibility through public HTTP endpoints", async ({ request, baseURL }) => {
  const root = "/api/admin/sites";
  const headers = { Origin: baseURL!, "X-Admin-Request": "1", "Content-Type": "application/json" };
  const fakeId = "00000000-0000-4000-8000-000000000001";

  async function call(method: string, path: string, status: number, data?: unknown, origin = baseURL!) {
    const res = await request.fetch(path, {
      method, headers: { ...headers, Origin: origin }, data: data === undefined ? undefined : JSON.stringify(data),
    });
    expect(res.status()).toBe(status);
    const admin = path.startsWith(root);
    expect(res.headers()["cache-control"]).toContain("no-store");
    if (admin) expect(res.headers()["cache-control"]).toContain("private");
    const raw = await res.text();
    expect(/"objectKey"|"passwordHash"|"tokenHash"|private fixture error|stack trace/.test(raw)).toBe(false);
    const result = JSON.parse(raw);
    if (status >= 400) expect(result.error.message).toBeTruthy();
    return result;
  }

  const get = (path: string, status = 200) => call("GET", path, status);
  const targets = [["POST", root], ["PATCH", root + "/" + fakeId], ["DELETE", root + "/" + fakeId]];
  for (const [method, path] of [...targets, ["GET", root], ["GET", root + "/" + fakeId]]) {
    expect((await call(method, path, 401)).error.code).toBe("UNAUTHENTICATED");
  }

  await withFixture(async (db, username, password) => {
    const login = await request.post("/api/admin/auth/login", { headers, data: { username, password } });
    expect(login.status()).toBe(200);
    for (const [method, path] of targets) {
      expect((await call(method, path, 403, {}, "https://example.invalid")).error.code).toBe("FORBIDDEN");
    }

    await withCommunes(db, async ([communeId, other, inactive], prefix) => {
      const area = await db.commune.findUniqueOrThrow({ where: { id: communeId } });
      const list = "/api/communes/" + area.slug + "/sites";
      const count = async () => {
        const catalog = (await get("/api/communes")).data as { id: string; publishedSiteCount: number }[];
        return catalog.find(row => row.id === communeId)?.publishedSiteCount;
      };
      const name = prefix + " Đình Cà Mau";
      const minimal = { name, communeId };
      expect(await count()).toBe(0);
      expect((await get(root + "/bad", 400)).error.code).toBe("VALIDATION_ERROR");
      expect((await get(root + "/" + fakeId, 404)).error.code).toBe("SITE_NOT_FOUND");
      expect((await call("POST", root, 400, { communeId })).error.code).toBe("VALIDATION_ERROR");
      expect((await call("POST", root, 404, { name, communeId: inactive })).error.code).toBe("COMMUNE_NOT_FOUND");
      const post = await call("POST", root, 201, {
        ...minimal, introduction: "Giới thiệu", address: "Địa chỉ", educationalValue: null,
        milestones: [{ title: "Sau", sortOrder: 2 }, { title: "Trước", dateLabel: "Năm 1", sortOrder: 0 }],
      });
      const site = post.data;
      const path = root + "/" + site.id;
      const detail = "/api/sites/" + site.slug;
      expect(site.slug).toBe(prefix + "-dinh-ca-mau");
      expect(site.deletedAt).toBeNull();
      expect(site.commune.id).toBe(communeId);
      expect(site.milestones[0].title).toBe("Trước");
      expect((await get(path)).data).toEqual(site);
      expect(await count()).toBe(1);
      expect((await get(list)).items[0].slug).toBe(site.slug);
      expect((await get(detail)).data.milestones).toEqual(site.milestones);

      const duplicate = (await call("POST", root, 201, minimal)).data;
      expect(duplicate.slug).toBe(site.slug + "-2");
      expect((await call("POST", root, 409, { ...minimal, slug: site.slug.toUpperCase() })).error.code).toBe("SLUG_CONFLICT");
      const filter = root + "?limit=1&communeId=" + communeId + "&query=" + encodeURIComponent("đÌnh");
      const first = await get(filter);
      expect(first.nextCursor).toBeTruthy();
      const second = await get(filter + "&cursor=" + first.nextCursor);
      expect([first.items[0].id, second.items[0].id]).toEqual([site.id, duplicate.id].sort());
      expect(second.nextCursor).toBeNull();
      expect((await get(root + "?query=%25")).items).toEqual([]);
      expect((await get(root + "?communeId=" + other)).items).toEqual([]);
      await get(root + "?limit=101", 400);
      await get(root + "?cursor=" + first.nextCursor, 400);

      await call("PATCH", path, 400, { slug: "forbidden" });
      await call("PATCH", path, 404, { communeId: inactive });
      await call("PATCH", path, 400, { name: "Sai", milestones: [
        { title: "X", sortOrder: 1 }, { title: "Y", sortOrder: 1 },
      ] });
      expect((await get(path)).data).toEqual(site);
      const patch = (await call("PATCH", path, 200, { name: "Tên mới", introduction: null })).data;
      expect(patch).toMatchObject({ slug: site.slug, introduction: null, address: site.address, milestones: site.milestones });
      expect((await get(detail)).data.name).toBe("Tên mới");
      const replacement = [{ title: "Mốc mới", sortOrder: 4, description: "Mô tả" }];
      await call("PATCH", path, 200, { communeId: other, milestones: replacement });
      expect((await get(detail)).data.milestones).toMatchObject(replacement);
      expect(await count()).toBe(1);
      expect((await get(list)).items).toHaveLength(1);
      await call("PATCH", path, 200, { communeId, milestones: [] });
      expect((await get(detail)).data.milestones).toEqual([]);
      expect(await count()).toBe(2);
      await call("PATCH", path, 200, { milestones: replacement });

      await db.siteMedia.create({ data: {
        siteId: site.id, status: "READY", mediaType: "IMAGE", mimeType: "image/jpeg",
        displayOrder: 0, createdAt: new Date(Date.now() - 600000), objectKey: prefix + "/sample", lastStorageError: "private fixture error",
        sizeBytes: BigInt("9007199254740993"),
      } });
      const ready = (await get(path)).data.media[0];
      expect(ready.sizeBytes).toBe("9007199254740993");
      expect(ready.url).toBe("https://127.0.0.1:4444/" + prefix + "/sample");
      expect((await get(detail)).data.media[0].url).toBe(ready.url);
      const deleted = await call("DELETE", path, 202, {});
      expect(deleted.data).toEqual({ id: site.id, deleted: true, mediaCleanup: { status: "PENDING", remaining: 1 } });
      expect(await count()).toBe(1);
      expect((await get(list)).items).toHaveLength(1);
      await get(detail, 404);
      expect((await get(root)).items).toHaveLength(1);
      expect((await get(root + "?includeDeleted=true")).items).toHaveLength(2);
      await call("PATCH", path, 404, { name: "Không thể sửa" });
      await call("POST", root, 409, { ...minimal, slug: site.slug });
      expect(await call("DELETE", path, 202, {})).toEqual(deleted);
      const hidden = (await get(path)).data;
      expect(hidden.deletedAt).toBeTruthy();
      expect(hidden.milestones).toMatchObject(replacement);
      expect(hidden.media[0]).toMatchObject({
        status: "DELETING", url: null, cleanupAttemptCount: 2, objectDeletedAt: null,
      });
      const otherPath = root + "/" + duplicate.id;
      const edits = await Promise.all(["A", "B", "C", "D"].map(name =>
        request.patch(otherPath, { headers, data: { name, milestones: [{ title: name, sortOrder: 0 }] } })));
      expect(edits.some(r => r.status() === 200)).toBe(true);
      for (const result of edits) {
        expect([200, 409]).toContain(result.status());
        const json = await result.json();
        if (result.status() === 409) expect(json.error.code).toBe("CONFLICT");
        else expect(json.data.milestones[0].title).toBe(json.data.name);
      }
      const saved = (await get(otherPath)).data;
      expect(saved.milestones).toHaveLength(1);
      expect(saved.milestones[0].title).toBe(saved.name);
      await call("DELETE", otherPath, 400, { target: "bad" });
      const done = await call("DELETE", otherPath, 200, {});
      expect(done.data.mediaCleanup).toEqual({ status: "COMPLETED", remaining: 0 });
      expect(await call("DELETE", otherPath, 200)).toEqual(done);
      expect(await count()).toBe(0);
      expect((await get(list)).items).toEqual([]);
      expect((await request.post("/api/admin/auth/logout", { headers, data: {} })).status()).toBe(204);
      await get(root, 401);
    });
  });
});
