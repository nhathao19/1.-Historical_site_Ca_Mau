import type { Locator, Page } from "@playwright/test";
import {
  disableWebGL,
  expect,
  makeSyntheticSearchItems,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

const BROKEN_COVER = "https://fixture.invalid/cover-broken.png";
const UNSAFE_COVER = "http://fixture.invalid/cover.png";
// First row of makeSyntheticCatalog, and the only row published with 3 sites.
const SYNTHETIC_COMMUNE = "Xã Giả 01";

const VIEWPORTS = [
  { label: "desktop", width: 1280, height: 720 },
  { label: "mobile", width: 390, height: 844 },
  { label: "narrow", width: 320, height: 720 },
] as const;

const PUBLIC_ROUTES = [
  { path: "/", current: "Bản đồ di tích" },
  { path: "/tim-kiem", current: "Tìm di tích" },
  { path: "/bo-suu-tap", current: "Bộ sưu tập" },
] as const;

test.describe("public visual accessibility", () => {
  // These cases resize to desktop, the mobile project size, and 320px.
  // Running them again in the mobile project would repeat the same checks.
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "Viewport coverage is applied inside each test.");
    await installSyntheticPublicData(page);
  });

  test("public map, collection, and search have no horizontal overflow at desktop, mobile, and 320px", async ({
    page,
  }) => {
    test.setTimeout(60_000);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Khám phá di sản" })).toBeVisible();
    await expect(page.getByRole("button", { name: /, \d+ di tích$/ })).toHaveCount(64);
    await openSyntheticSites(page, SYNTHETIC_COMMUNE);
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expectNoHorizontalOverflow(page, `map ${viewport.label}`);
    }

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/tim-kiem");
    await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
    await page.getByRole("button", { name: "Tìm di tích" }).click();
    await expect(page.getByText(/2 di tích phù hợp/)).toBeVisible();
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expectNoHorizontalOverflow(page, `search ${viewport.label}`);
    }

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/bo-suu-tap");
    await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await expectNoHorizontalOverflow(page, `collections ${viewport.label}`);
    }
  });

  test("direct public routes expose aria-current only on the active navigation link", async ({ page }) => {
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route.path);
      const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
      await expect(nav.locator("[aria-current='page']")).toHaveCount(1);
      for (const name of ["Bản đồ di tích", "Tìm di tích", "Truyền thống", "Bộ sưu tập"]) {
        const link = nav.getByRole("link", { name });
        if (name === route.current) await expect(link).toHaveAttribute("aria-current", "page");
        else await expect(link).not.toHaveAttribute("aria-current", "page");
      }
    }
  });

  test("skip link and keyboard focus expose a visible outline", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".place")).toHaveCount(64);
    const skip = page.getByRole("link", { name: "Đến nội dung" });
    await expect(skip).toHaveAttribute("href", "#noi-dung");
    expect(await skip.evaluate(el => getComputedStyle(el).clipPath)).toContain("inset");

    await resetTabStart(page);
    await focusByTab(page, skip);
    await expectVisibleOutline(skip);
    expect(await skip.evaluate(el => getComputedStyle(el).clipPath)).toBe("none");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#noi-dung$/);
    await expect(page.locator("main#noi-dung")).toBeInViewport();

    await page.goto("/");
    await expect(page.locator(".place")).toHaveCount(64);
    await resetTabStart(page);
    const mapLink = page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", {
      name: "Bản đồ di tích",
    });
    await focusByTab(page, mapLink);
    await expectVisibleOutline(mapLink);
    const homeSearch = page.getByRole("combobox", { name: "Tìm xã, phường" });
    await focusByTab(page, homeSearch);
    await expectVisibleOutline(homeSearch);

    await page.goto("/tim-kiem");
    await resetTabStart(page);
    const searchbox = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
    await focusByTab(page, searchbox);
    await expectVisibleOutline(searchbox);

    await page.goto("/bo-suu-tap");
    await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
    await resetTabStart(page);
    const communeFilter = page.getByLabel("Địa phương");
    await focusByTab(page, communeFilter);
    await expectVisibleOutline(communeFilter);
  });

  test("reduced motion collapses transitions and hover movement", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });

    await page.goto("/");
    await expect(page.locator(".place")).toHaveCount(64);
    await expectReducedMotion(
      page.getByRole("navigation", { name: "Điều hướng chính" }).getByRole("link", { name: "Bản đồ di tích" }),
    );
    await expectReducedMotion(page.getByRole("combobox", { name: "Tìm xã, phường" }));
    await expectReducedMotion(page.getByRole("button", { name: "Làm mới dữ liệu" }));

    await page.goto("/tim-kiem");
    await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
    await page.getByRole("button", { name: "Tìm di tích" }).click();
    const result = page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).getByRole("link").first();
    await expect(result).toBeVisible();
    await expectReducedMotion(result);

    await page.goto("/bo-suu-tap");
    const card = page.getByRole("list", { name: "Danh sách di tích trong bộ sưu tập" }).getByRole("listitem").first();
    await expect(card).toBeVisible();
    await expectReducedMotion(card);
  });

  test("decorative heroes and card covers fall back without remote images", async ({ page }) => {
    const commune = await syntheticCommune(page);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    await expect(page.locator(".place")).toHaveCount(64);
    await expect(page.locator("main .intro img")).toHaveCount(0);
    await expect(page.locator("main .intro")).toContainText("Không gian địa lý văn hóa");
    await expect(page.locator("#camauVectorMap")).toHaveCount(0);
    await openSyntheticSites(page, commune.name);
    const siteCards = page.locator(".results .siteCard");
    await expect(siteCards).toHaveCount(3);
    await expect(siteCards.locator("img")).toHaveCount(0);
    await expect(siteCards.locator(".placeholder")).toHaveCount(3);
    await expect(siteCards.locator(".placeholder").getByText("Ảnh chưa sẵn sàng")).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.locator("main .intro img")).toHaveCount(0);

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/tim-kiem");
    await expect(page.getByRole("heading", { name: "Tìm kiếm Di tích & Bài viết" })).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
    await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
    await page.getByRole("button", { name: "Tìm di tích" }).click();
    const results = page.getByRole("list", { name: "Kết quả tìm kiếm di tích" });
    await expect(results.getByRole("listitem")).toHaveCount(2);
    await expect(results.locator("img")).toHaveCount(0);
    await expect(results.locator("svg").first()).toBeVisible();
    await page.setViewportSize({ width: 320, height: 720 });
    await expectNoHorizontalOverflow(page, "search hero 320px");

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/bo-suu-tap");
    const collectionHero = page.locator(".collectionHero");
    await expect(collectionHero.getByRole("figure").getByText("Ảnh chưa sẵn sàng")).toBeVisible();
    await expect(collectionHero.locator("img")).toHaveCount(0);
    const collectionCards = page.getByRole("list", { name: "Danh sách di tích trong bộ sưu tập" }).getByRole("listitem");
    await expect(collectionCards).toHaveCount(3);
    await expect(collectionCards.locator("img")).toHaveCount(0);
    await expect(collectionCards.locator(".placeholder")).toHaveCount(3);
    await expect(collectionCards.getByText("Ảnh chưa sẵn sàng")).toHaveCount(3);
    await page.setViewportSize({ width: 320, height: 720 });
    await expect(collectionHero.getByRole("figure").getByText("Ảnh chưa sẵn sàng")).toBeVisible();
    await expectNoHorizontalOverflow(page, "collection hero 320px");
  });
});

async function installSyntheticPublicData(page: Page) {
  await disableWebGL(page);
  await page.route("https://fixture.invalid/**", route =>
    route.fulfill({ status: 404, contentType: "text/plain", body: "missing" }),
  );
  const catalog = await mockSyntheticCatalog(page);
  const commune = catalog.rows[0];
  await page.route(`${OFFLINE_ORIGIN}/api/communes/${commune.slug}/sites*`, route =>
    route.fulfill({
      json: {
        commune: { id: commune.id, name: commune.name, slug: commune.slug },
        items: [
          siteCard("khong-anh", "Di tích Giả không ảnh", null),
          siteCard("khong-an-toan", "Di tích Giả liên kết không an toàn", UNSAFE_COVER),
          siteCard("anh-hong", "Di tích Giả ảnh hỏng", BROKEN_COVER),
        ],
        nextCursor: null,
      },
    }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: collectionPayload() }),
  );
}

async function syntheticCommune(page: Page) {
  const catalog = await mockSyntheticCatalog(page);
  return catalog.rows[0];
}

function siteCard(slug: string, name: string, coverImageUrl: string | null) {
  return {
    id: `site-${slug}`,
    name,
    slug: `di-tich-gia-${slug}`,
    introduction: "Mô tả giả phục vụ kiểm thử offline.",
    coverImageUrl,
  };
}

function collectionPayload() {
  const items = [
    siteCard("khong-anh", "Di tích Giả không ảnh", null),
    siteCard("khong-an-toan", "Di tích Giả liên kết không an toàn", UNSAFE_COVER),
    siteCard("anh-hong", "Di tích Giả ảnh hỏng", BROKEN_COVER),
  ].map(({ name, slug, coverImageUrl }) => ({
    slug,
    name,
    introduction: "Giới thiệu giả phục vụ kiểm thử offline.",
    commune: { slug: "xa-gia-01", name: "Xã Giả 01" },
    rank: "unclassified",
    rankLabel: "Chưa phân loại",
    theme: "history",
    themeLabel: "Lịch sử",
    source: null,
    themeSource: null,
    rankNote: null,
    coverImageUrl,
  }));
  return {
    items,
    total: items.length,
    filters: { commune: null, rank: null, theme: null },
    options: {
      communes: [{ slug: "xa-gia-01", name: "Xã Giả 01" }],
      ranks: [{ value: "unclassified", label: "Chưa phân loại" }],
      themes: [{ value: "history", label: "Lịch sử" }],
    },
  };
}

async function openSyntheticSites(page: Page, communeName: string) {
  await page.getByRole("button", { name: `${communeName}, 3 di tích` }).click();
  await expect(page.getByRole("heading", { name: communeName })).toBeVisible();
  await expect(page.locator(".results .siteCard")).toHaveCount(3);
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    `${label} overflows horizontally`,
  ).toBe(true);
}

async function resetTabStart(page: Page) {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
}

async function focusByTab(page: Page, target: Locator, steps = 16) {
  for (let i = 0; i < steps; i += 1) {
    if (await target.evaluate(node => node === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

async function expectVisibleOutline(locator: Locator) {
  await expect(locator).toBeFocused();
  const outline = await locator.evaluate(el => {
    const style = getComputedStyle(el);
    return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
  });
  expect(outline.style).not.toBe("none");
  expect(outline.width).toBeGreaterThanOrEqual(2);
}

async function expectReducedMotion(locator: Locator) {
  const timing = await locator.evaluate(el => {
    const style = getComputedStyle(el);
    return { transition: style.transitionDuration, animation: style.animationDuration };
  });
  expect(maxTimeMs(timing.transition)).toBeLessThanOrEqual(1);
  expect(maxTimeMs(timing.animation)).toBeLessThanOrEqual(1);
  await locator.hover();
  const transform = await locator.evaluate(el => getComputedStyle(el).transform);
  expect(isStationary(transform), transform).toBe(true);
}

function maxTimeMs(raw: string) {
  const values = raw
    .split(",")
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      if (part.endsWith("ms")) return Number.parseFloat(part);
      if (part.endsWith("s")) return Number.parseFloat(part) * 1000;
      return Number.NaN;
    })
    .filter(value => Number.isFinite(value));
  return values.length ? Math.max(...values) : 0;
}

function isStationary(transform: string) {
  if (transform === "none") return true;
  const matched = /^matrix\(([^)]+)\)$/.exec(transform);
  if (!matched) return false;
  const [a, b, c, d, tx, ty] = matched[1].split(",").map(part => Number.parseFloat(part));
  return [a, b, c, d, tx, ty].every(value => Number.isFinite(value))
    && Math.abs(a - 1) < 0.01
    && Math.abs(d - 1) < 0.01
    && Math.abs(b) < 0.01
    && Math.abs(c) < 0.01
    && Math.abs(tx) < 0.5
    && Math.abs(ty) < 0.5;
}

async function expectDecorativeHero(page: Page, kind: "coast" | "pattern", width: number) {
  const intro = page.locator("main .intro");
  await expect(intro.locator("img")).toHaveCount(0);
  const graphic = kind === "coast" ? intro.locator("svg.coast") : intro.locator(".heroPattern");
  const hiddenBelow = kind === "coast" ? 620 : 800;
  if (width <= hiddenBelow) await expect(graphic).toBeHidden();
  else await expect(graphic).toBeVisible();
}
