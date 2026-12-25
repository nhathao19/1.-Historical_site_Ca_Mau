import {
  disableWebGL,
  expect,
  makeSyntheticSiteDetail,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

const COMMUNE_OPTIONS = [
  { slug: "xa-bac", name: "Xã Bắc" },
  { slug: "xa-nam", name: "Xã Nam" },
];

const RANK_OPTIONS = [
  { value: "special", label: "Di tích quốc gia đặc biệt" },
  { value: "national", label: "Di tích quốc gia" },
  { value: "provincial", label: "Di tích cấp tỉnh" },
  { value: "unclassified", label: "Chưa phân loại" },
];

const THEME_OPTIONS = [
  { value: "history", label: "Lịch sử" },
  { value: "culture", label: "Văn hóa" },
  { value: "architecture", label: "Kiến trúc" },
  { value: "person", label: "Nhân vật" },
  { value: "unclassified", label: "Chưa phân loại" },
];

const SYNTHETIC_ITEMS = [
  {
    slug: "ben-vam-lung-mock",
    name: "Di tích Mẫu Đặc biệt",
    introduction: "Giới thiệu ngắn di tích mẫu đặc biệt.",
    commune: { slug: "xa-nam", name: "Xã Nam" },
    rank: "special",
    rankLabel: "Di tích quốc gia đặc biệt",
    theme: "history",
    themeLabel: "Lịch sử",
    source: "https://example.gov.vn/special",
    themeSource: "https://example.gov.vn/special",
    rankNote: "QĐ mẫu 01",
    coverImageUrl: null,
  },
  {
    slug: "dinh-mau-mock",
    name: "Đình Mẫu Kiến trúc",
    introduction: "Giới thiệu ngắn đình mẫu.",
    commune: { slug: "xa-bac", name: "Xã Bắc" },
    rank: "national",
    rankLabel: "Di tích quốc gia",
    theme: "architecture",
    themeLabel: "Kiến trúc",
    source: "https://example.gov.vn/national",
    themeSource: "https://example.gov.vn/national",
    rankNote: "QĐ mẫu 02",
    coverImageUrl: null,
  },
  {
    slug: "di-tich-chua-xep-hang",
    name: "Nhà tưởng niệm Mẫu",
    introduction: null,
    commune: { slug: "xa-bac", name: "Xã Bắc" },
    rank: "unclassified",
    rankLabel: "Chưa phân loại",
    theme: "unclassified",
    themeLabel: "Chưa phân loại",
    source: null,
    themeSource: null,
    rankNote: null,
    coverImageUrl: null,
  },
];

function filterPayload(urlString: string) {
  const params = new URL(urlString).searchParams;
  const commune = params.get("commune") || null;
  const rank = params.get("rank") || null;
  const theme = params.get("theme") || null;
  const items = SYNTHETIC_ITEMS.filter(item => {
    if (commune && item.commune.slug !== commune) return false;
    if (rank && item.rank !== rank) return false;
    if (theme && item.theme !== theme) return false;
    return true;
  });
  return {
    items,
    total: items.length,
    filters: { commune, rank, theme },
    options: {
      communes: COMMUNE_OPTIONS,
      ranks: RANK_OPTIONS,
      themes: THEME_OPTIONS,
    },
  };
}

test("4th Shell nav navigates to /bo-suu-tap and sets aria-current strictly on Bộ sưu tập", async ({
  page,
}) => {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: filterPayload(route.request().url()) }),
  );

  await page.goto("/");
  const mobileMenuBtn = page.getByRole("button", { name: "Mở menu điều hướng" });
  const isMobile = await mobileMenuBtn.isVisible();
  if (isMobile) {
    await mobileMenuBtn.click();
  }
  const nav = page.getByRole("navigation", {
    name: isMobile ? "Điều hướng di động" : "Điều hướng chính",
  });
  const collectionsLink = nav.getByRole("link", { name: "Bộ sưu tập" });
  await expect(collectionsLink).toBeVisible();
  await collectionsLink.click();

  await expect(page).toHaveURL(/\/bo-suu-tap$/);
  if (isMobile) {
    await mobileMenuBtn.click();
  }
  await expect(nav.getByRole("link", { name: "Bộ sưu tập" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Bản đồ di tích" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Tìm di tích" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Truyền thống" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("renders truthful count, safe cover fallback, public source links or Chưa phân loại, and detail links", async ({
  page,
}) => {
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: filterPayload(route.request().url()) }),
  );

  await page.goto("/bo-suu-tap");
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();

  const list = page.getByRole("list", { name: "Danh sách di tích trong bộ sưu tập" });
  await expect(list.locator("li")).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Di tích Mẫu Đặc biệt", exact: true })).toHaveAttribute(
    "href",
    "/di-tich/ben-vam-lung-mock",
  );
  await expect(
    page.locator('a[href="https://example.gov.vn/special"]'),
  ).toHaveAttribute("rel", "noopener noreferrer");
  await expect(
    page.locator('a[href="https://example.gov.vn/special"]'),
  ).toHaveAttribute("target", "_blank");
  await expect(list.getByText("Chưa phân loại").first()).toBeVisible();
});

test("filters by commune, rank, and theme, preserves locality options, updates URL, and resets cleanly", async ({
  page,
}) => {
  const seenUrls: string[] = [];
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route => {
    seenUrls.push(route.request().url());
    return route.fulfill({ json: filterPayload(route.request().url()) });
  });

  await page.goto("/bo-suu-tap");
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();

  const communeSelect = page.getByLabel("Địa phương");
  const rankSelect = page.getByLabel("Cấp xếp hạng");
  const themeSelect = page.getByLabel("Chủ đề");
  const resetBtn = page.getByRole("button", { name: "Đặt lại bộ lọc" });

  await expect(resetBtn).toBeDisabled();

  await rankSelect.selectOption("national");
  await expect(page).toHaveURL(/rank=national/);
  await expect(page.getByText("Hiển thị 1 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
  await expect(communeSelect.locator("option")).toHaveCount(3);

  await communeSelect.selectOption("xa-bac");
  await themeSelect.selectOption("architecture");
  await expect(page).toHaveURL(/commune=xa-bac/);
  await expect(page).toHaveURL(/theme=architecture/);
  await expect(page.getByRole("link", { name: "Đình Mẫu Kiến trúc", exact: true })).toBeVisible();

  await resetBtn.click();
  await expect(page).toHaveURL(/\/bo-suu-tap$/);
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
  expect(seenUrls.some(url => url.includes("rank=national"))).toBe(true);
});

test("shows empty state when combined filters match no item and allows reset", async ({ page }) => {
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: filterPayload(route.request().url()) }),
  );

  await page.goto("/bo-suu-tap");
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();

  await page.getByLabel("Chủ đề").selectOption("person");
  await expect(page.getByText("Không tìm thấy di tích phù hợp với bộ lọc hiện tại.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Danh sách di tích trong bộ sưu tập" })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "Đặt lại bộ lọc" }).first().click();
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
});

test("503 error preserves selected filters and retry succeeds", async ({ page }) => {
  let attempt = 0;
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route => {
    attempt += 1;
    if (attempt === 2) {
      return route.fulfill({
        status: 503,
        json: { error: { code: "COLLECTION_SCOPE_EXCEEDED", message: "Tạm thời quá tải." } },
      });
    }
    return route.fulfill({ json: filterPayload(route.request().url()) });
  });

  await page.goto("/bo-suu-tap");
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();

  const rankSelect = page.getByLabel("Cấp xếp hạng");
  await rankSelect.selectOption("special");
  await expect(page.getByText("Tạm thời quá tải.")).toBeVisible();
  await expect(rankSelect).toHaveValue("special");

  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText("Hiển thị 1 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
  expect(attempt).toBe(3);
});

test("clicking collection card opens mocked article detail page offline", async ({ page }) => {
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: filterPayload(route.request().url()) }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/sites/ben-vam-lung-mock`, route =>
    route.fulfill({
      json: makeSyntheticSiteDetail("ben-vam-lung-mock", "Di tích Mẫu Đặc biệt"),
    }),
  );

  await page.goto("/bo-suu-tap");
  await page.getByRole("link", { name: "Di tích Mẫu Đặc biệt", exact: true }).click();
  await expect(page).toHaveURL(/\/di-tich\/ben-vam-lung-mock$/);
  await expect(page.getByRole("heading", { name: "Di tích Mẫu Đặc biệt", exact: true })).toBeVisible();
});

test("no horizontal overflow at 390px and 320px viewports", async ({ page }) => {
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: filterPayload(route.request().url()) }),
  );

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/bo-suu-tap");
    await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `collections overflow at ${width}px`,
    ).toBe(true);
  }
});

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test("hero renders verified cover photo with Nguồn tư liệu caption and single site tab stop", async ({
  page,
}) => {
  const validPhotoUrl = "https://media.example.invalid/special-cover.png";
  await page.route(`${validPhotoUrl}`, route =>
    route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from(TINY_PNG_BASE64, "base64"),
    }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route => {
    const base = filterPayload(route.request().url());
    const items = base.items.map(item =>
      item.slug === "ben-vam-lung-mock" ? { ...item, coverImageUrl: validPhotoUrl } : item,
    );
    return route.fulfill({ json: { ...base, items } });
  });

  await page.goto("/bo-suu-tap");
  const hero = page.locator(".collectionHero");
  const heroFigure = hero.getByRole("figure", { name: "Di tích nổi bật Di tích Mẫu Đặc biệt" });
  await expect(heroFigure).toBeVisible();

  const heroImg = heroFigure.getByRole("img", {
    name: "Ảnh bìa di tích Di tích Mẫu Đặc biệt (Xã Nam)",
  });
  await expect(heroImg).toBeVisible();
  await expect.poll(() => heroImg.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(1);

  await expect(heroFigure.getByText("Nguồn tư liệu: example.gov.vn ↗")).toBeVisible();
  await expect(heroFigure.locator('a[href="/di-tich/ben-vam-lung-mock"]')).toHaveCount(1);
  await expect(heroFigure.locator('a[href="https://example.gov.vn/special"]')).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  await expect(hero.locator(".heroPattern")).toHaveCount(0);
});

test("hero falls back to pattern when no displayed item has a valid cover photo", async ({
  page,
}) => {
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: filterPayload(route.request().url()) }),
  );

  await page.goto("/bo-suu-tap");
  await expect(page.getByText("Hiển thị 3 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();

  const hero = page.locator(".collectionHero");
  await expect(hero.getByRole("figure")).toHaveCount(0);
  await expect(hero.locator(".heroPattern")).toBeAttached();
});

test("Photo recovers when broken hero image URL is replaced by a valid image on filter change", async ({
  page,
}) => {
  const brokenPhotoUrl = "https://media.example.invalid/broken-special.png";
  const validPhotoUrl = "https://media.example.invalid/valid-national.png";
  let brokenRequests = 0;

  await page.route(brokenPhotoUrl, route => {
    brokenRequests += 1;
    return route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" });
  });
  await page.route(validPhotoUrl, route =>
    route.fulfill({
      status: 200,
      contentType: "image/png",
      body: Buffer.from(TINY_PNG_BASE64, "base64"),
    }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route => {
    const base = filterPayload(route.request().url());
    const items = base.items.map(item => {
      if (item.slug === "ben-vam-lung-mock") return { ...item, coverImageUrl: brokenPhotoUrl };
      if (item.slug === "dinh-mau-mock") return { ...item, coverImageUrl: validPhotoUrl };
      return item;
    });
    return route.fulfill({ json: { ...base, items } });
  });

  await page.goto("/bo-suu-tap");
  const hero = page.locator(".collectionHero");
  const specialFigure = hero.getByRole("figure", { name: "Di tích nổi bật Di tích Mẫu Đặc biệt" });
  await expect(specialFigure.getByText("Ảnh chưa sẵn sàng")).toBeVisible();
  expect(brokenRequests).toBeGreaterThanOrEqual(1);
  const brokenBeforeFilter = brokenRequests;

  await page.getByLabel("Cấp xếp hạng").selectOption("national");
  const nationalFigure = hero.getByRole("figure", { name: "Di tích nổi bật Đình Mẫu Kiến trúc" });
  const nationalImg = nationalFigure.getByRole("img", {
    name: "Ảnh bìa di tích Đình Mẫu Kiến trúc (Xã Bắc)",
  });
  await expect(nationalImg).toBeVisible();
  await expect.poll(() => nationalImg.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(1);
  await expect(nationalFigure.getByText("Ảnh chưa sẵn sàng")).toHaveCount(0);
  expect(brokenRequests).toBe(brokenBeforeFilter);
});
