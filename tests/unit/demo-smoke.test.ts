import { expect, test, vi } from "vitest";
import { smoke } from "../../scripts/demo-smoke";
import { localPublic } from "../../src/modules/media/delivery";

type Read = NonNullable<Parameters<typeof smoke>[0]>;
const key = "media/00000000-0000-4000-8000-000000000001";
const marker = "SYNTHETIC_ONLY";
const site = {
  slug: "test-history", name: marker, theme: "history", themeLabel: "Lịch sử",
  rank: "national", rankLabel: "Quốc gia", commune: { slug: "test", name: marker },
  coverImageUrl: localPublic + key,
};
const catalog = Array.from({ length: 64 }, (_, i) => ({
  sourceCode: String(10000 + i), boundaryVersion: "ca-mau-2026.10.8-v1", publishedSiteCount: 0,
}));

function fixture() {
  const json = (value: unknown) => ({ status: 200, type: "application/json", body: Buffer.from(JSON.stringify(value)) });
  const html = (value: string) => ({ status: 200, type: "text/html", body: Buffer.from("<main>" + value + "</main>") });
  const routes = new Map<string, Awaited<ReturnType<Read>>>();
  routes.set("/", html("<title>Bản đồ di tích</title>"));
  routes.set("/tim-kiem", html("<title>Tìm di tích</title>"));
  routes.set("/bo-suu-tap", html("<title>Bộ sưu tập di tích</title>"));
  routes.set("/truyen-thong", html('<nav aria-label="Mục lục chuyên đề"></nav>'));
  routes.set("/api/communes", json({ data: catalog }));
  routes.set("/api/heritage-collections", json({ items: [site], total: 1 }));
  routes.set("/api/sites/test-history", json({ data: { ...site, address: marker, media: [], milestones: [] } }));
  routes.set("/di-tich/test-history", html("Đang tải tư liệu…"));
  routes.set("/admin", { ...html(""), status: 307, location: "/admin/login" });
  routes.set("/admin/login", html('<input name="username"><input name="password" type="password">'));
  const read = vi.fn<Read>(async (port, path, image) => {
    if (port === 8787 && path === "/") return { ...html(""), body: Buffer.from("Local R2 demo") };
    if (port === 8787 && image && path === new URL(site.coverImageUrl).pathname)
      return { status: 206, type: "image/png", body: Buffer.from("89504e470d0a1a0a", "hex") };
    const response = routes.get(path);
    if (port !== 43120 || !response) throw Error(marker);
    return response;
  });
  return { read, routes, json, log: vi.fn() };
}

test("smoke checks both local services without logging content or credentials", async () => {
  const { read, log } = fixture();
  expect(await smoke(read, log)).toBe(0);
  expect(read).toHaveBeenCalledWith(43120, "/api/sites/test-history");
  expect(read).toHaveBeenCalledWith(8787, new URL(site.coverImageUrl).pathname, true);
  expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
});

test("bad catalog, inconsistent total, wrong redirect and timeout fail without following or leaking", async () => {
  const { read, log, routes, json } = fixture();
  routes.set("/api/communes", json({ data: [...catalog.slice(1), catalog[1]] }));
  routes.set("/api/heritage-collections", json({ items: [site], total: 2 }));
  routes.set("/admin", { ...json(null), status: 307, location: "https://example.invalid/" + marker });
  read.mockRejectedValueOnce(Object.assign(Error(marker), { name: "AbortError" }));
  expect(await smoke(read, log)).toBe(1);
  expect(read.mock.calls.some(([, path]) => path.includes(marker) || path.includes("/api/sites/"))).toBe(false);
  const report = JSON.stringify(log.mock.calls);
  for (const label of ["64 địa bàn", "Danh mục", "Quản trị"]) expect(report).toContain("LỖI · " + label);
  expect(report).toContain("quá 15 giây");
  expect(report).not.toContain(marker);
});

test("a collection cannot redirect the detail or image requests", async () => {
  const { read, log, routes, json } = fixture();
  routes.set("/api/heritage-collections", json({ total: 1, items: [{
    ...site, slug: "../admin", coverImageUrl: "https://example.invalid/" + key,
  }] }));
  expect(await smoke(read, log)).toBe(1);
  expect(read.mock.calls.some(([, path, image]) => image || path.includes("..") || path.includes(key))).toBe(false);
});
