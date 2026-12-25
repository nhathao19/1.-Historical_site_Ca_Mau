import {
  disableWebGL,
  expect,
  makeSyntheticCatalog,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

test("catalog 503 error shows notice and retry loads 64 synthetic communes", async ({ page }) => {
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  let shouldFail = true;
  let failedRequests = 0;
  let succeededRequests = 0;

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, route => {
    if (shouldFail) {
      failedRequests += 1;
      return route.fulfill({ status: 503, json: {} });
    }
    succeededRequests += 1;
    return route.fulfill({ json: { data: catalog.rows } });
  });

  await page.goto("/");
  await expect(page.getByText(/Không thể tải bản đồ và danh sách xã, phường/)).toBeVisible();
  expect(failedRequests).toBeGreaterThanOrEqual(1);
  expect(succeededRequests).toBe(0);

  shouldFail = false;
  await page.getByRole("button", { name: "Thử lại" }).click();

  await expect(page.locator(".place")).toHaveCount(64);
  expect(succeededRequests).toBeGreaterThanOrEqual(1);
});

test("catalog deadline times out instead of hanging forever", async ({ page }) => {
  test.setTimeout(35_000);
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  let releasePending!: () => void;
  const pendingGate = new Promise<void>(resolve => {
    releasePending = resolve;
  });

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, async route => {
    await pendingGate;
    await route.abort().catch(() => {});
  });

  try {
    const communesRequested = page.waitForRequest(`${OFFLINE_ORIGIN}/api/communes`);
    await page.goto("/");
    await communesRequested;
    await expect(page.getByText(/Đang đối chiếu địa giới/)).toBeVisible();

    await expect(page.getByText(/Quá thời gian tải bản đồ và danh sách xã, phường/)).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
  } finally {
    releasePending();
  }
});

test("commune site list error retries and keeps focus inside feedback region", async ({ page }) => {
  await disableWebGL(page);
  const catalog = await mockSyntheticCatalog(page);
  const target = catalog.rows[0];
  let shouldFail = true;
  let failedRequests = 0;
  let succeededRequests = 0;

  await page.route(`${OFFLINE_ORIGIN}/api/communes/${target.slug}/sites*`, route => {
    if (shouldFail) {
      failedRequests += 1;
      return route.fulfill({ status: 503, json: {} });
    }
    succeededRequests += 1;
    return route.fulfill({
      json: {
        commune: { id: target.id, name: target.name, slug: target.slug },
        items: [
          {
            id: "s1",
            name: "Di tích Giả 01",
            slug: "di-tich-gia-01",
            introduction: "Mô tả giả.",
            coverImageUrl: null,
          },
        ],
        nextCursor: null,
      },
    });
  });

  await page.goto("/");
  await expect(page.locator(".place")).toHaveCount(64);
  await page.getByRole("button", { name: `${target.name}, 3 di tích` }).click();

  await expect(page.getByText(/Không thể tải danh sách di tích/)).toBeVisible();
  expect(failedRequests).toBeGreaterThanOrEqual(1);
  expect(succeededRequests).toBe(0);

  shouldFail = false;
  await page.locator(".panel").getByRole("button", { name: "Thử lại" }).click();
  await expect(page.locator(".feedback")).toBeFocused();
  await expect(page.getByText("Di tích Giả 01")).toBeVisible();
  expect(succeededRequests).toBeGreaterThanOrEqual(1);
});

test("whitespace filter and keyboard focus transitions on select and back", async ({ page }) => {
  await disableWebGL(page);
  const catalog = await mockSyntheticCatalog(page);
  const target = catalog.rows[0];

  await page.route(`${OFFLINE_ORIGIN}/api/communes/${target.slug}/sites*`, route =>
    route.fulfill({
      json: {
        commune: { id: target.id, name: target.name, slug: target.slug },
        items: [],
        nextCursor: null,
      },
    }),
  );

  await page.goto("/");
  await expect(page.locator(".place")).toHaveCount(64);

  const searchbox = page.getByRole("searchbox", { name: "Tìm xã, phường" });
  await searchbox.fill("  xa\t\tgia   01  ");
  await expect(page.locator(".place")).toHaveCount(1);

  await page.getByRole("button", { name: `${target.name}, 3 di tích` }).click();
  await expect(page.getByRole("heading", { name: target.name })).toBeVisible();
  await expect(page.locator(".panel")).toBeFocused();

  await page.getByRole("button", { name: "Tất cả xã, phường" }).click();
  await expect(page.getByRole("searchbox", { name: "Tìm xã, phường" })).toBeFocused();
});
