import { test as base, expect, type Page } from "@playwright/test";
import { entries } from "../../scripts/demo-data";
import type { Commune } from "../../src/modules/learning/catalog";

const test = base.extend<{ checked: Page }>({
  checked: async ({ page, baseURL }, runTest) => {
    const errors: string[] = [];
    page.on("pageerror", err => errors.push(err.message.slice(0, 140)));
    page.on("console", msg => {
      if (/hydration|hydrating|Minified React error/i.test(msg.text())) errors.push("hydration");
    });
    await page.route("**/*", route => {
      const req = route.request();
      if (/^https?:/.test(req.url()) && (!req.url().startsWith(baseURL + "/") || req.method() !== "GET")) {
        errors.push("Unexpected network " + new URL(req.url()).hostname);
        return route.abort();
      }
      return route.continue();
    });
    await runTest(page);
    expect(errors).toEqual([]);
  },
});

const ready = async (page: Page) => {
  await expect(page.locator(".atlas")).toHaveAttribute("data-state", "ready", { timeout: 24000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
};
const shot = (page: Page, name: string) => page.screenshot({
  path: "test-results/learning-screens/" + test.info().project.name + "-" + name + ".png", fullPage: true,
});

test("real catalog with 64 areas, keyboard, detail panel and tradition", async ({ checked: page }) => {
  const catalog = page.waitForResponse("**/api/communes");
  const geo = page.waitForResponse("**/geo/ca-mau-2026.10.8-v1.geojson");
  await page.goto("/");
  const rows: Commune[] = (await (await catalog).json()).data;
  expect(rows).toHaveLength(64);
  expect((await geo).ok()).toBe(true);
  await ready(page);
  await expect(page.locator(".place")).toHaveCount(64);
  await expect(page.getByText("CC BY 4.0")).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
  await expect(page.getByText("MIT", { exact: true })).toHaveAttribute("href", "/geo/LICENSE-thanglequoc.txt");
  await shot(page, "home");
  const search = page.getByRole("searchbox");
  await search.fill("khong co ket qua");
  await expect(page.getByText(/Không tìm thấy xã/)).toBeVisible();
  await search.fill("dat mui");
  await expect(page.locator(".place")).toHaveCount(1);
  await search.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Xã Đất Mũi" })).toBeVisible();
  await expect(page.locator(".mapBadge")).toHaveText("Xã Đất Mũi");
  const row = rows.find(c => c.sourceCode === "32248")!;
  if (!row.publishedSiteCount) await expect(page.getByText(/Chưa có di tích được đăng tải/)).toBeVisible();
  await expect(page.locator(".panelHead p")).toHaveText(row.publishedSiteCount + " di tích");
  await expect(page.locator(".mapHost")).toHaveAttribute("aria-busy", "false");
  await shot(page, "selected");
  await page.getByRole("link", { name: "Truyền thống", exact: true }).click();
  await expect(page.locator("blockquote")).toContainText("Quyết thắng");
  await expect(page.locator("#llvt-ca-mau footer a")).toHaveCount(2);
  await shot(page, "tradition");
});

test("canvas selects ward, mainland and island with mouse or touch", async ({ checked: page }, info) => {
  await page.goto("/");
  await ready(page);
  const canvas = page.locator("canvas");
  const badge = page.locator(".mapBadge");
  const done = () => expect(page.locator(".mapHost")).toHaveAttribute("aria-busy", "false");
  // Measure the actual projection using two geographic label anchors, without a global map handle.
  for (const [name, lng, lat] of [
    ["Phường Bạc Liêu", 105.7085, 9.289412],
    ["Xã Đất Mũi", 104.805125, 8.6448915],
    ["Xã Đất Mũi", 104.83268, 8.437207],
  ] as const) {
    await done();
    const box = (await canvas.boundingBox())!;
    const dot = async (text: string) => {
      const tag = (await page.locator(".mapName").filter({ hasText: text }).boundingBox())!;
      return { x: tag.x + tag.width / 2 - box.x, y: tag.y + tag.height - box.y };
    };
    const a = await dot("Đất Mũi");
    const b = await dot("Bạc Liêu");
    const scale = (b.x - a.x) / (105.7085 - 104.805125);
    const position = { x: a.x + scale * (lng - 104.805125), y: a.y - scale * (lat - 8.6448915) / Math.cos(9 * Math.PI / 180) };
    if (info.project.use.hasTouch) await canvas.tap({ position });
    else await canvas.click({ position });
    await expect(badge).toHaveText(name);
    await done();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.getByRole("button", { name: "Tất cả xã, phường" }).click();
    await expect(badge).toContainText("64");
  }
});

test("version mismatch blocks selection until a successful retry", async ({ checked: page }) => {
  await page.route("**/api/communes", async route => {
    const rows = (await (await route.fetch()).json()).data;
    rows[0].boundaryVersion = "older";
    await route.fulfill({ json: { data: rows } });
  }, { times: 1 });
  await page.goto("/");
  await expect(page.getByText(/không khớp/)).toBeVisible();
  await expect(page.locator("canvas,.place")).toHaveCount(0);
  await page.getByRole("button", { name: "Thử lại" }).click();
  await ready(page);
});

test("fallback without WebGL, retry list, pagination, detail and back link", async ({ checked: page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        return type === "webgl2" ? null : Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
  let commune: Commune;
  await page.route("**/api/communes", async route => {
    const rows: Commune[] = (await (await route.fetch()).json()).data;
    commune = rows.find(c => c.sourceCode === "32248")!;
    commune.publishedSiteCount = 21;
    await route.fulfill({ json: { data: rows } });
  });
  const image = "https://fixture.invalid/test.gif";
  await page.route(image, route => route.fulfill({
    contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"),
  }));
  const card = (i: number) => ({ id: String(i), slug: "thu-" + i, name: "Di tích thử " + i,
    introduction: "Dữ liệu kiểm thử", coverImageUrl: i === 1 ? image : null });
  let calls = 0;
  await page.route("**/api/communes/*/sites?*", async route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("limit")).toBe("20");
    if (!calls++) return route.fulfill({ status: 503, json: {} });
    const more = params.get("cursor");
    if (more) expect(more).toBe("next/+==");
    return route.fulfill({ json: {
      commune, items: more ? [card(21)] : Array.from({ length: 20 }, (_, i) => card(i + 1)),
      nextCursor: more ? null : "next/+==",
    } });
  });
  await page.route("**/api/sites/thu-21", route => route.fulfill({ json: { data: {
    ...card(21), commune, address: "Địa chỉ thử", educationalValue: "Giá trị thử",
    introduction: "<b>Văn bản</b>",
    milestones: [{ id: "b", sortOrder: 2, title: "Sau" }, { id: "a", sortOrder: 1, title: "Trước", dateLabel: "Mốc thử" }],
    media: [{ id: "a", type: "IMAGE", url: image, altText: "Ảnh thử", displayOrder: 0 },
      { id: "b", type: "VIDEO", url: "https://fixture.invalid/test.mp4", altText: "Video thử", displayOrder: 1 }],
  } } }));
  await page.goto("/");
  await expect(page.getByText("Không thể hiển thị bản đồ.")).toBeVisible();
  await page.getByRole("button", { name: "Xã Đất Mũi, 21 di tích" }).click();
  await expect(page.getByText(/Không thể tải danh sách di tích/)).toBeVisible();
  await page.locator(".panel").getByRole("button", { name: "Thử lại" }).click();
  await expect(page.locator(".siteCard")).toHaveCount(20);
  await expect(page.locator(".siteCard img")).toHaveCount(1);
  await expect(page.locator(".siteCard .placeholder")).toHaveCount(19);
  await page.getByText("Xem thêm").click();
  await expect(page.locator(".siteCard")).toHaveCount(21);
  await page.getByText("Di tích thử 21", { exact: true }).click();
  await expect(page).toHaveURL(/di-tich\/thu-21$/);
  await expect(page.locator("h3")).toHaveText(["Trước", "Sau"]);
  await expect(page.locator(".lead")).toHaveText("<b>Văn bản</b>");
  await expect(page.locator(".address")).toContainText("Địa chỉ thử");
  await expect(page.locator(".value")).toContainText("Giá trị thử");
  await expect(page.getByAltText("Ảnh thử")).toHaveAttribute("src", image);
  await expect(page.locator("video[controls]")).toHaveAttribute("src", "https://fixture.invalid/test.mp4");
  await page.getByRole("link", { name: "Xã Đất Mũi" }).click();
  await expect(page.getByRole("heading", { name: "Xã Đất Mũi" })).toBeVisible();
});

test("late response for an earlier selection cannot replace the current empty list", async ({ checked: page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const response = page.waitForResponse("**/api/communes");
  await page.goto("/");
  const rows: Commune[] = (await (await response).json()).data;
  const [first, second] = rows;
  await ready(page);
  await page.route("**/api/communes/*/sites?*", async route => {
    const slow = route.request().url().includes("/" + first.slug + "/");
    if (slow) await held;
    await route.fulfill({ json: {
      commune: slow ? first : second, nextCursor: null,
      items: slow ? [{ id: "old", name: "Phản hồi cũ", slug: "old", introduction: null, coverImageUrl: null }] : [],
    } });
  });
  const requested = page.waitForRequest("**/api/communes/" + first.slug + "/sites?*");
  await page.locator(".place").filter({ hasText: first.name }).click();
  await requested;
  await expect(page.getByText("Đang tải di tích…")).toBeVisible();
  await page.getByText("Tất cả xã, phường").click();
  await page.locator(".place").filter({ hasText: second.name }).click();
  await expect(page.getByText("Chưa có di tích được đăng tải")).toBeVisible();
  release();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  await expect(page.locator(".siteCard")).toHaveCount(0);
});

test("site 404, network failure and retry with optional fields absent", async ({ checked: page }) => {
  await page.route("**/api/sites/missing", route => route.fulfill({ status: 404, json: {} }));
  await page.goto("/di-tich/missing");
  await expect(page.getByRole("heading", { name: "Không tìm thấy di tích" })).toBeVisible();
  let first = true;
  await page.route("**/api/sites/short", route => {
    if (first) { first = false; return route.fulfill({ status: 503, json: {} }); }
    return route.fulfill({ json: { data: {
      id: "short", name: "Tư liệu thử", slug: "short", commune: { name: "Xã thử", slug: "xa-thu" },
      address: null, introduction: null, educationalValue: null, milestones: [], media: [],
    } } });
  });
  await page.goto("/di-tich/short");
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByRole("heading", { name: "Tư liệu thử" })).toBeVisible();
  await expect(page.locator("figure,video,article section,.address")).toHaveCount(0);
});

test("Tân Thành displays two tradition readings separately from three seeded heritage sites", async ({ checked: page }) => {
  await page.goto("/?xa=phuong-tan-thanh");
  await ready(page);
  await expect(page.locator(".unitReadings .siteCard")).toHaveCount(2);
  await expect(page.locator(".unitReadings")).toContainText("không phải địa điểm tham quan");
  for (const slug of ["cai-nhuc-tan-thanh", "dinh-than-tan-thanh", "dinh-than-tan-dinh"]) {
    await expect(page.locator('.results > a[href="/di-tich/' + slug + '"]')).toBeVisible();
  }
  await page.locator(".unitReadings a[href='/truyen-thong#trung-doan-896']").click();
  await expect(page.locator("#trung-doan-896 h2").first()).toHaveText("Trung đoàn Bộ binh 896");
  await expect(page.locator("#trung-doan-896 footer a")).toHaveCount(2);
  await page.goto("/?xa=phuong-tan-thanh");
  await page.locator(".unitReadings a[href='/truyen-thong#llvt-ca-mau']").click();
  await expect(page.locator("#llvt-ca-mau blockquote")).toContainText("Quyết thắng");
  await page.goto("/di-tich/cai-nhuc-tan-thanh");
  await expect(page.locator(".address")).toContainText("Nguyễn Văn Lang");
  await page.goto("/?xa=xa-da-bac");
  await ready(page);
  await expect(page.locator(".unitReadings")).toHaveCount(0);
});

test("map labels include every published heritage area and the Tân Thành reading area", async ({ checked: page }) => {
  const response = page.waitForResponse("**/api/communes");
  await page.goto("/");
  const rows: Commune[] = (await (await response).json()).data;
  await ready(page);
  const expected = rows.filter(row => row.publishedSiteCount > 0 || row.sourceCode === "32025");
  await expect(page.locator(".mapNameContent")).toHaveCount(expected.length);
  for (const row of expected) {
    await expect(page.locator('.mapNameContent[data-area-code="' + row.sourceCode + '"]'))
      .toHaveText(row.name.replace(/^(Xã|Phường) /, ""));
  }
  await expect(page.locator('.mapName[data-area-code="32248"]')).toHaveText("Đất Mũi");
});

test("demo details match published milestones and source links without contacting external sites", async ({ checked: page }) => {
  for (const entry of entries) {
    await page.goto("/di-tich/" + entry.slug);
    const article = page.locator("article");
    await expect(article.locator("h1")).toHaveText(entry.name);
    await expect(article.locator("ol li b")).toHaveText(entry.dates.map(([date]) => date));
    await expect(article.locator("ol li h3")).toHaveText(entry.dates.map(([, title]) => title));
    const links = article.locator("footer a");
    await expect(links).toHaveCount(entry.sources.length);
    for (const [i, url] of entry.sources.entries()) {
      await expect(links.nth(i)).toHaveAttribute("href", url);
      await expect(links.nth(i)).toHaveAttribute("target", "_blank");
      await expect(links.nth(i)).toHaveAttribute("rel", /noopener/);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
