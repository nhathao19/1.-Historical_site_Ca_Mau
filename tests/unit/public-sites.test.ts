import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as list } from "../../src/app/api/communes/[slug]/sites/route";
import { GET as detail } from "../../src/app/api/sites/[slug]/route";
import { mediaUrl } from "../../src/modules/media/delivery";
import { delivery } from "../../src/modules/sites/public-http";
import { nextCursor, readPage } from "../../src/modules/sites/public-page";

const db = vi.hoisted(() => ({ commune: { findUnique: vi.fn() }, site: { findUnique: vi.fn() } }));
vi.mock("../../src/server/persistence/prisma", () => ({ createClient: () => db }));
const origin = "https://127.0.0.1:43105";
const params = Promise.resolve({ slug: "xa-mau" });
const request = new Request("http://localhost/api/communes/xa-mau/sites");
const site = { name: "Di tích mẫu", id: "00000000-0000-4000-8000-000000000001" };

beforeEach(() => { vi.stubEnv("DATABASE_URL", "mock"); });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
  Reflect.deleteProperty(globalThis, "communeDb");
  delete delivery.origin;
});

test("opaque cursor binds both sort fields to the commune and enforces page bounds", () => {
  const cursor = nextCursor("xa-mau", site);
  expect(readPage("xa-mau", new URLSearchParams())).toEqual({ limit: 20, after: null });
  expect(readPage("xa-mau", new URLSearchParams({ cursor, limit: "100" }))).toEqual({ limit: 100, after: site });
  expect(() => readPage("other", new URLSearchParams({ cursor }))).toThrow();
  expect(() => readPage("xa-mau", new URLSearchParams({ cursor: nextCursor("xa-mau", { ...site, id: "bad" }) }))).toThrow();
});

test.each(["limit=0", "limit=-1", "limit=101", "limit=2.5", "limit=", "limit=1&limit=2",
  "cursor=", "cursor=bad!", "cursor=e30", "cursor=a&cursor=b"])("invalid page %s", async query => {
  const res = await list(new Request(request.url + "?" + query), { params });
  expect(res.status).toBe(400);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
  expect(db.commune.findUnique).not.toHaveBeenCalled();
});

test("delivery URL encodes key segments and rejects missing, unsafe or foreign paths", () => {
  expect(mediaUrl(origin, "a/b #?.png")).toBe(origin + "/a/b%20%23%3F.png");
  for (const key of ["", "/a", "../a", "a/./b", "https://other/a", "a\\b"]) {
    expect(() => mediaUrl(origin, key)).toThrow();
  }
  for (const base of [undefined, "http://localhost", origin + "/path", origin + "?q", "invalid"]) {
    expect(() => mediaUrl(base, "a")).toThrow();
  }
});

test("a missing delivery configuration fails safely only for selected media", async () => {
  const row = { ...site, media: [{ objectKey: "private/a", mediaType: "IMAGE" }] };
  db.site.findUnique.mockResolvedValue(row);
  const response = await detail(request, { params });
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect((await response.json()).error.code).toBe("STORAGE_UNAVAILABLE");
  delivery.origin = origin;
  const success = await detail(request, { params });
  expect((await success.json()).data.media).toEqual([{ type: "IMAGE", url: origin + "/private/a" }]);
});

test("not found and DB errors stay generic and uncacheable", async () => {
  db.site.findUnique.mockResolvedValueOnce(null).mockRejectedValueOnce(Error("sensitive"));
  for (const [status, code] of [[404, "NOT_FOUND"], [500, "INTERNAL_ERROR"]]) {
    const res = await detail(request, { params });
    expect(res.status).toBe(status);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { error } = await res.json();
    expect(error).toEqual({ code, message: expect.any(String) });
    expect(error.message).not.toContain("sensitive");
  }
});
