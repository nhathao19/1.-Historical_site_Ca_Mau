import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { adminFilters, createInput, patchInput, SiteError, slugCandidate, uuid } from "../../src/modules/sites/admin-input";
import { adminRequest } from "../../src/modules/sites/admin-http";
import { nextCursor } from "../../src/modules/sites/public-page";

const auth = vi.hoisted(() => vi.fn());
const findMany = vi.hoisted(() => vi.fn());
vi.mock("../../src/modules/auth/runtime", () => ({ currentAdmin: auth }));
vi.mock("../../src/server/persistence/prisma", () => ({ createClient: () => ({ site: { findMany } }) }));

const communeId = "00000000-0000-4000-8000-000000000001";
const origin = "http://localhost";
const valid = { name: " Đình  Tân-Hưng! ", communeId };
const headers = { origin, "Content-Type": "application/json", "X-Admin-Request": "1" };

beforeEach(() => {
  vi.stubEnv("DATABASE_URL", "mock");
  vi.stubEnv("APP_ORIGIN", origin);
  auth.mockResolvedValue({ admin: { id: "primary" } });
});
afterEach(() => {
  Reflect.deleteProperty(globalThis, "communeDb");
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

test("slug, Unicode limits and PATCH null vs missing", () => {
  expect(createInput(valid).base).toBe("dinh-tan-hung");
  expect(createInput({ ...valid, slug: "  CÀ MAU " })).toMatchObject({ base: "ca-mau", explicit: true });
  expect(createInput({ ...valid, slug: " " }).explicit).toBe(false);
  expect(slugCandidate("a".repeat(240), 22)).toBe("a".repeat(237) + "-22");
  expect(patchInput({ address: null }).fields).toEqual({ address: null });
  expect(patchInput({ address: null }).milestones).toBeUndefined();
  expect(patchInput({ milestones: [] }).milestones).toEqual([]);
  expect(() => uuid("invalid")).toThrow(SiteError);
});

test.each([null, [], {}, { ...valid, communeId: null }, { ...valid, name: " " },
  { ...valid, name: "a".repeat(241) }, { ...valid, slug: "!!!" }, { ...valid, media: [] },
  { ...valid, deletedAt: null }, { ...valid, introduction: 1 },
])("invalid create payload %#", value => {
  expect(() => createInput(value)).toThrow(SiteError);
});

test.each([{}, { name: null }, { communeId: "" }, { slug: "no" }, { milestones: null },
  { milestones: [{ title: "", sortOrder: 1 }] },
  { milestones: [{ title: "x", sortOrder: -1 }] },
  { milestones: [{ title: "x", sortOrder: 1.1 }] },
  { milestones: [{ title: "x", sortOrder: 2147483648 }] },
  { milestones: [{ title: "x", sortOrder: 1, dateLabel: "x".repeat(81) }] },
  { milestones: [{ title: "x", sortOrder: 0 }, { title: "y", sortOrder: 0 }] },
])("invalid patch payload %#", value => {
  expect(() => patchInput(value)).toThrow(SiteError);
});

test("cursor contains both sort keys and belongs to one admin filter", () => {
  const params = new URLSearchParams({ query: "Vườn", communeId });
  const f = adminFilters(params);
  expect(f).toMatchObject({ limit: 20, includeDeleted: false });
  params.set("cursor", nextCursor(f.scope, { name: "Vườn", id: communeId }));
  expect(adminFilters(params).after).toEqual({ name: "Vườn", id: communeId });
  params.set("includeDeleted", "true");
  expect(() => adminFilters(params)).toThrow();
  for (const bad of ["includeDeleted=yes", "query=x&query=y", "limit=0", "limit=101", "communeId=invalid", "cursor=bad"]) {
    expect(() => adminFilters(new URLSearchParams(bad))).toThrow();
  }
});

test("all five operations require a session before validation or DB access", async () => {
  auth.mockResolvedValue(null);
  for (const [method, id] of [["GET"], ["POST"], ["PATCH", communeId], ["DELETE", communeId], ["GET", communeId]]) {
    const res = await adminRequest(new Request(origin, { method }), id);
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect((await res.json()).error.code).toBe("UNAUTHENTICATED");
  }
  expect(findMany).not.toHaveBeenCalled();
});

test("all writes require same origin, custom header and JSON", async () => {
  for (const method of ["POST", "PATCH", "DELETE"]) {
    for (const bad of [{ origin: "https://elsewhere.invalid" }, { "Content-Type": "text/plain" }, { "X-Admin-Request": "" }]) {
      const req = new Request(origin, { method, headers: { ...headers, ...bad } });
      expect((await adminRequest(req, method === "POST" ? undefined : communeId)).status).toBe(403);
    }
  }
});

test("invalid JSON and DB errors never disclose diagnostic messages", async () => {
  const malformed = await adminRequest(new Request(origin, { method: "POST", headers, body: "{" }));
  expect(malformed.status).toBe(400);
  findMany.mockRejectedValueOnce(Error("private diagnostic"));
  const res = await adminRequest(new Request(origin));
  expect(res.status).toBe(500);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect(await res.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: expect.any(String) } });
  for (const failure of [
    { code: "P2034" },
    { code: "P2010", meta: { driverAdapterError: { cause: { originalCode: "40001" } } } },
  ]) {
    findMany.mockRejectedValueOnce(failure);
    expect((await adminRequest(new Request(origin))).status).toBe(409);
  }
  findMany.mockRejectedValueOnce({ code: "P2010", meta: { code: "other" } });
  expect((await adminRequest(new Request(origin))).status).toBe(500);
});
