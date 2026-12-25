import { disableWebGL, expect, mockSyntheticCatalog, test } from "./fixtures";

const SYNTHETIC_COLLECTION_ITEMS = [
  {
    slug: "ben-vam-lung",
    name: "Di tích Bến Vàm Lũng",
    introduction: "Giới thiệu ngắn di tích Bến Vàm Lũng phục vụ học tập.",
    commune: { slug: "xa-tan-an", name: "Xã Tân An" },
    rank: "special",
    rankLabel: "Di tích quốc gia đặc biệt",
    theme: "history",
    themeLabel: "Lịch sử",
    source: "https://bvhttdl.gov.vn/mau",
    themeSource: "https://bvhttdl.gov.vn/mau",
    rankNote: "QĐ 1473/QĐ-TTg (26/11/2024)",
    coverImageUrl: null,
  },
  {
    slug: "can-cu-cai-chanh",
    name: "Căn cứ Cái Chanh",
    introduction: "Giới thiệu ngắn Căn cứ Cái Chanh.",
    commune: { slug: "xa-ninh-thanh-loi", name: "Xã Ninh Thạnh Lợi" },
    rank: "special",
    rankLabel: "Di tích quốc gia đặc biệt",
    theme: "history",
    themeLabel: "Lịch sử",
    source: "https://dsvh.gov.vn/mau",
    themeSource: "https://dsvh.gov.vn/mau",
    rankNote: "QĐ 2280/QĐ-TTg (31/12/2020)",
    coverImageUrl: null,
  },
  {
    slug: "can-cu-tinh-uy-lung-la-nha-the",
    name: "Căn cứ Tỉnh ủy tại Lung Lá – Nhà Thể",
    introduction: "Di tích lịch sử cấp tỉnh tại xã Lương Thế Trân.",
    commune: { slug: "xa-luong-the-tran", name: "Xã Lương Thế Trân" },
    rank: "provincial",
    rankLabel: "Di tích cấp tỉnh",
    theme: "history",
    themeLabel: "Lịch sử",
    source: "https://sites.google.com/mau",
    themeSource: "https://sites.google.com/mau",
    rankNote: "QĐ 373/QĐ-UBND (11/06/2007)",
    coverImageUrl: null,
  },
  {
    slug: "dia-diem-thanh-lap-luc-luong-thanh-nien-xung-phong-ca-mau",
    name: "Địa điểm thành lập Lực lượng Thanh niên xung phong tỉnh Cà Mau",
    introduction: "Hồ sơ di tích lịch sử cấp tỉnh tại xã Lương Thế Trân.",
    commune: { slug: "xa-luong-the-tran", name: "Xã Lương Thế Trân" },
    rank: "provincial",
    rankLabel: "Di tích cấp tỉnh",
    theme: "history",
    themeLabel: "Lịch sử",
    source: "https://congbao.camau.gov.vn/mau",
    themeSource: "https://www.camauditich.edu.vn/mau",
    rankNote: "QĐ 1689/QĐ-UBND (21/09/2023)",
    coverImageUrl: null,
  },
];

function mockCollections(page: import("@playwright/test").Page, items = SYNTHETIC_COLLECTION_ITEMS) {
  return page.route("**/api/heritage-collections**", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items,
        total: items.length,
        filters: { commune: null, rank: null, theme: null },
        options: {
          communes: [{ slug: "xa-luong-the-tran", name: "Xã Lương Thế Trân" }],
          ranks: [],
          themes: [],
        },
      }),
    });
  });
}

async function expectNoOverflow(page: import("@playwright/test").Page, label: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `Horizontal overflow at ${label}`).toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }) => {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);
  await mockCollections(page);
});

test("header nav exposes Hành trình and Trình chiếu with accurate aria-current across viewports", async ({ page }) => {
  for (const route of [
    { path: "/hanh-trinh", activeLabel: "Hành trình" },
    { path: "/trinh-chieu", activeLabel: "Trình chiếu" },
  ]) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(route.path);
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    await expect(nav.getByRole("link", { name: route.activeLabel })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(nav.locator("[aria-current='page']")).toHaveCount(1);

    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 720 });
      await expectNoOverflow(page, `${route.path} ${width}px`);
    }
  }
});

test("A-20.1 journey runner handles start, next/prev, progress x/n, completion, restart, and missing-image fallback", async ({ page }) => {
  await page.goto("/hanh-trinh");
  await expect(page.getByRole("heading", { name: "Hành trình khám phá di sản" })).toBeVisible();
  await expect(page.getByText(/hành trình học tập ảo/i).first()).toBeVisible();

  const card = page.locator("li").filter({ hasText: "Khám phá Lương Thế Trân" });
  await card.getByRole("button", { name: "Bắt đầu" }).click();

  await expect(page.getByText(/Tiến độ 1\/2/)).toBeVisible();
  await expect(page.getByText("Ảnh chưa sẵn sàng")).toBeVisible();
  await expect(page.getByRole("link", { name: "Đọc chi tiết" })).toHaveAttribute(
    "href",
    "/di-tich/can-cu-tinh-uy-lung-la-nha-the",
  );

  await page.getByRole("button", { name: "Tiếp theo" }).click();
  await expect(page.getByText(/Tiến độ 2\/2/)).toBeVisible();

  await page.getByRole("button", { name: "Hoàn thành" }).click();
  await expect(page.getByText(/Bạn đã hoàn thành hành trình/)).toBeVisible();

  await page.getByRole("button", { name: "Bắt đầu lại" }).first().click();
  await expect(page.getByText(/Tiến độ 1\/2/)).toBeVisible();
});

test("A-20.1 shows error/retry and empty states cleanly", async ({ page }) => {
  let attempt = 0;
  await page.route("**/api/heritage-collections**", async route => {
    attempt += 1;
    if (attempt === 1) {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { message: "Lỗi tải tạm thời." } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [],
        total: 0,
        filters: { commune: null, rank: null, theme: null },
        options: { communes: [], ranks: [], themes: [] },
      }),
    });
  });

  await page.goto("/hanh-trinh");
  await expect(page.getByText("Lỗi tải tạm thời.")).toBeVisible();
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText("Chưa có dữ liệu hành trình khả dụng")).toBeVisible();
});

test("A-20.2 validates invalid journey param, supports keyboard controls, and falls back when Fullscreen API fails", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      value: () => Promise.reject(new Error("Fullscreen denied")),
    });
  });

  await page.goto("/trinh-chieu?journey=khong-ton-tai");
  await expect(
    page.getByText(/Mã hành trình trên liên kết không hợp lệ/),
  ).toBeVisible();

  const card = page.locator("li").filter({ hasText: "Khám phá Lương Thế Trân" });
  await card.getByRole("button", { name: "Bắt đầu trình chiếu" }).click();

  await expect(page.getByText("Slide 1 / 2")).toBeVisible();
  await page.getByRole("button", { name: "Toàn màn hình" }).click();
  await expect(
    page.getByText(/Không thể bật chế độ toàn màn hình/),
  ).toBeVisible();

  // Keyboard shortcuts should still advance slides cleanly.
  await page.locator("body").click({ position: { x: 10, y: 10 } });
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Slide 2 / 2")).toBeVisible();

  await page.keyboard.press("Home");
  await expect(page.getByText("Slide 1 / 2")).toBeVisible();

  await page.keyboard.press("End");
  await expect(page.getByText("Slide 2 / 2")).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("Slide 1 / 2")).toBeVisible();

  // Global site theme must remain untouched.
  const siteTheme = await page.evaluate(() => document.documentElement.dataset.theme ?? "light");
  expect(siteTheme).toBe("light");

  // Escape exits presentation even when a control button is focused.
  await page.getByRole("button", { name: "Sau →" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Chế độ trình chiếu di sản" })).toBeVisible();
});

test("A-20.2 real fullscreen keeps stage and all controls inside viewport at projector resolutions", async ({ page }) => {
  await page.goto("/trinh-chieu?journey=kham-pha-luong-the-tran");
  await expect(page.getByText("Slide 1 / 2")).toBeVisible();

  const stage = page.getByRole("region", { name: /Trình chiếu:/ });
  const fullscreenBtn = page.getByRole("button", { name: "Toàn màn hình" });

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    const isCurrentlyFullscreen = await page.evaluate(() => Boolean(document.fullscreenElement));
    if (!isCurrentlyFullscreen) {
      await fullscreenBtn.click();
    }

    const entered = await page.evaluate(() => Boolean(document.fullscreenElement));
    test.skip(!entered, "Headless browser environment rejected real Fullscreen API.");

    const metrics = await stage.evaluate(el => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      innerHeight: window.innerHeight,
    }));
    expect(metrics.scrollHeight, `stage scrollHeight at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(
      metrics.innerHeight + 1,
    );

    for (const label of ["Thu nhỏ", "Thoát (Esc)", "← Trước", "Sau →"]) {
      const box = await page.getByRole("button", { name: label }).boundingBox();
      expect(box, `${label} boundingBox at ${viewport.width}x${viewport.height}`).not.toBeNull();
      if (!box) continue;
      expect(box.y, `${label} top >= 0`).toBeGreaterThanOrEqual(0);
      expect(
        box.y + box.height,
        `${label} bottom <= ${viewport.height}`,
      ).toBeLessThanOrEqual(viewport.height + 1);
    }
  }
});
