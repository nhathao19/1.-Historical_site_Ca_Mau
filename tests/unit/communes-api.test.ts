import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET } from "../../src/app/api/communes/route";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("../../src/server/persistence/prisma", () => ({
  createClient: () => ({ commune: { findMany } }),
}));

beforeEach(() => { vi.stubEnv("DATABASE_URL", "mock"); });
afterEach(() => {
  vi.unstubAllEnvs();
  Reflect.deleteProperty(globalThis, "communeDb");
  findMany.mockReset();
});

test("public GET selects only active communes and counts sites without a deletion date", async () => {
  const commune = {
    id: "00000000-0000-4000-8000-000000000001", sourceCode: "00123",
    boundaryVersion: "test", slug: "xa-mau", name: "Xã mẫu",
  };
  const fixtures = [
    { active: true, dates: [null, new Date(), null] },
    { active: false, dates: [null] },
  ];
  findMany.mockImplementation(({ where, select }) => fixtures
    .filter(row => row.active === where.isActive)
    .map(row => ({ ...commune, _count: {
      sites: row.dates.filter(date => date === select._count.select.sites.where.deletedAt).length,
    } })));
  const res = await GET();
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ data: [{ ...commune, publishedSiteCount: 2 }] });
  expect(findMany).toHaveBeenCalledWith({
    where: { isActive: true }, orderBy: { sourceCode: "asc" },
    select: {
      id: true, sourceCode: true, boundaryVersion: true, slug: true, name: true,
      _count: { select: { sites: { where: { deletedAt: null } } } },
    },
  });
});

test("empty list is a successful response", async () => {
  findMany.mockResolvedValue([]);
  const res = await GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ data: [] });
});

test("database failures return a Vietnamese error without internal details", async () => {
  findMany.mockRejectedValue(new Error("internal detail"));
  const res = await GET();
  expect(res.status).toBe(500);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({
    error: { code: "INTERNAL_ERROR", message: "Không thể tải danh sách xã, phường. Vui lòng thử lại sau." },
  });
});
