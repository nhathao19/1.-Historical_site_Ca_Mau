import {
  disableWebGL,
  expect,
  makeSyntheticSearchItems,
  makeSyntheticSiteDetail,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

test("home CTA (main) navigates to /tim-kiem and sets aria-current strictly on Tìm di tích", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);

  await page.goto("/");
  const mainCta = page.locator("main").getByRole("link", { name: "Tìm di tích" });
  await expect(mainCta).toBeVisible();
  await mainCta.click();

  await expect(page).toHaveURL(/\/tim-kiem$/);
  const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
  await expect(nav.getByRole("link", { name: "Tìm di tích" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Bản đồ di tích" })).not.toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Truyền thống" })).not.toHaveAttribute("aria-current", "page");
});

test("invalid queries show validation message without sending API requests", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  let requests = 0;
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    requests += 1;
    return route.fulfill({ json: { items: [], total: 0 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" });
  const submit = page.getByRole("button", { name: "Tìm di tích" });

  await submit.click();
  await expect(page.getByText(/Vui lòng nhập từ khóa tìm kiếm/)).toBeVisible();

  await input.fill("a");
  await submit.click();
  await expect(page.getByText(/2 đến 100 ký tự/)).toBeVisible();

  expect(requests).toBe(0);
});

test("accented query with extra whitespace renders truthful count and direct links", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  const items = makeSyntheticSearchItems(2);
  let seenQuery = "";
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    seenQuery = new URL(route.request().url()).searchParams.get("q") ?? "";
    return route.fulfill({ json: { items, total: items.length } });
  });

  await page.goto("/tim-kiem");
  await page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" }).fill("  Di   tích\tGiả  ");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText(/2 di tích phù hợp/)).toBeVisible();
  expect(seenQuery).toContain("Di");
  await expect(page.getByRole("link", { name: /Di tích Giả 01/ })).toHaveAttribute(
    "href",
    "/di-tich/di-tich-gia-01",
  );
  await expect(page.getByRole("link", { name: /Di tích Giả 02/ })).toHaveAttribute(
    "href",
    "/di-tich/di-tich-gia-02",
  );
});

test("23 results paginate locally as 20 + 3 with Xem thêm", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  const items = makeSyntheticSearchItems(23);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items, total: items.length } }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText(/23 di tích phù hợp.*20\/23/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(20);

  await page.getByRole("button", { name: /Xem thêm \(3 còn lại\)/ }).click();
  await expect(page.getByText(/23 di tích phù hợp.*23\/23/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(23);
});

test("empty search result shows distinct no-match state", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" }).fill("khong co");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText(/Không tìm thấy di tích phù hợp/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" })).toHaveCount(0);
});

test("503 error preserves input and retry succeeds", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  let attempt = 0;
  const items = makeSyntheticSearchItems(1);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    attempt += 1;
    if (attempt === 1) {
      return route.fulfill({
        status: 503,
        json: { error: { code: "SEARCH_SCOPE_EXCEEDED", message: "Tạm thời quá tải." } },
      });
    }
    return route.fulfill({ json: { items, total: 1 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" });
  await input.fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText("Tạm thời quá tải.")).toBeVisible();
  await expect(input).toHaveValue("Di tích Giả");

  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText(/1 di tích phù hợp/)).toBeVisible();
  expect(attempt).toBe(2);
});

test("malformed response shows clear error without crashing and retry succeeds", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  let attempt = 0;
  const items = makeSyntheticSearchItems(1);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    attempt += 1;
    if (attempt === 1) {
      return route.fulfill({
        json: { items: [{ name: "Thiếu commune", slug: "bad", commune: null }], total: 2 },
      });
    }
    return route.fulfill({ json: { items, total: 1 } });
  });

  await page.goto("/tim-kiem");
  await page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText(/Dữ liệu tìm kiếm không hợp lệ/)).toBeVisible();
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText(/1 di tích phù hợp/)).toBeVisible();
  expect(attempt).toBe(2);
});

test("slow older query cannot overwrite newer query result", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  let releaseOld!: () => void;
  const oldGate = new Promise<void>(resolve => {
    releaseOld = resolve;
  });

  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, async route => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    if (q === "cu cham") {
      await oldGate;
      await route.fulfill({
        json: { items: makeSyntheticSearchItems(1, "Kết quả Cũ"), total: 1 },
      }).catch(() => {});
      return;
    }
    await route.fulfill({
      json: { items: makeSyntheticSearchItems(1, "Kết quả Mới"), total: 1 },
    });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" });
  const submit = page.getByRole("button", { name: "Tìm di tích" });

  await input.fill("cu cham");
  await submit.click();
  await expect(page.getByText("Đang tìm di tích…")).toBeVisible();

  await input.fill("moi nhanh");
  await submit.click();
  await expect(page.getByText("Kết quả Mới 01")).toBeVisible();

  releaseOld();
  await expect(page.getByText("Kết quả Mới 01")).toBeVisible();
  await expect(page.getByText("Kết quả Cũ 01")).toHaveCount(0);
});

test("duplicate submit of identical pending query does not send a second request", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });

  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, async route => {
    requests += 1;
    await gate;
    await route.fulfill({ json: { items: makeSyntheticSearchItems(1), total: 1 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" });
  const submit = page.getByRole("button", { name: "Tìm di tích" });

  await input.fill("Trung Lap");
  await submit.click();
  await expect(page.getByText("Đang tìm di tích…")).toBeVisible();
  await submit.click();
  expect(requests).toBe(1);

  release();
  await expect(page.getByText(/1 di tích phù hợp/)).toBeVisible();
});

test("clicking search result opens mocked article detail page offline", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  const items = makeSyntheticSearchItems(1);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items, total: 1 } }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/sites/di-tich-gia-01`, route =>
    route.fulfill({ json: makeSyntheticSiteDetail("di-tich-gia-01", "Di tích Giả 01") }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();
  await page.getByRole("link", { name: /Di tích Giả 01/ }).click();

  await expect(page).toHaveURL(/\/di-tich\/di-tich-gia-01$/);
  await expect(page.getByRole("heading", { name: "Di tích Giả 01" })).toBeVisible();
});

test("no horizontal overflow at 390px and 320px viewports", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: makeSyntheticSearchItems(3), total: 3 } }),
  );

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });

    await page.goto("/");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `home overflow at ${width}px`,
    ).toBe(true);

    await page.goto("/tim-kiem");
    await page.getByRole("searchbox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
    await page.getByRole("button", { name: "Tìm di tích" }).click();
    await expect(page.getByText(/3 di tích phù hợp/)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `search overflow at ${width}px`,
    ).toBe(true);
  }
});
