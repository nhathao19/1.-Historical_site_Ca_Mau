import {
  disableWebGL,
  expect,
  makeSyntheticCatalog,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

test("catalog 503 error shows notice and retry loads 64 synthetic communes", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  let attempt = 0;

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, route => {
    attempt += 1;
    if (attempt === 1) {
      return route.fulfill({ status: 503, json: {} });
    }
    return route.fulfill({ json: { data: catalog.rows } });
  });

  await page.goto("/");
  await expect(page.getByText(/Không thể tải bản đồ và danh sách xã, phường/)).toBeVisible();
  await page.getByRole("button", { name: "Thử lại" }).click();

  await expect(page.locator(".place")).toHaveCount(64);
  expect(attempt).toBe(2);
});

test("catalog deadline times out instead of hanging forever", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  await disableWebGL(page);
  await page.clock.install();
  const catalog = makeSyntheticCatalog();

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  // Intentionally leave /api/communes hanging until aborted or test ends.
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, () => {});

  await page.goto("/");
  await expect(page.getByText(/Đang đối chiếu địa giới/)).toBeVisible();

  await page.clock.fastForward(12_500);
  await expect(page.getByText(/Quá thời gian tải bản đồ và danh sách xã, phường/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
});

test("commune site list error retries and keeps focus inside feedback region", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
  await disableWebGL(page);
  const catalog = await mockSyntheticCatalog(page);
  const target = catalog.rows[0];
  let attempt = 0;

  await page.route(`${OFFLINE_ORIGIN}/api/communes/${target.slug}/sites*`, route => {
    attempt += 1;
    if (attempt === 1) {
      return route.fulfill({ status: 503, json: {} });
    }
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
  await page.locator(".panel").getByRole("button", { name: "Thử lại" }).click();
  await expect(page.locator(".feedback")).toBeFocused();
  await expect(page.getByText("Di tích Giả 01")).toBeVisible();
  expect(attempt).toBe(2);
});

test("whitespace filter and keyboard focus transitions on select and back", async ({ page, publicOfflineGuard: _publicOfflineGuard }) => {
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
