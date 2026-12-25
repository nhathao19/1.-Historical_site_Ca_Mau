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
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );

  await page.goto("/");
  await expect(page.locator(".place")).toHaveCount(64);

  const searchbox = page.getByRole("combobox", { name: "Tìm xã, phường" });
  await searchbox.fill("  xa\t\tgia   01  ");
  await expect(page.locator(".place")).toHaveCount(1);

  await page.getByRole("button", { name: `${target.name}, 3 di tích` }).click();
  await expect(page.getByRole("heading", { name: target.name })).toBeVisible();
  await expect(page.locator(".panel")).toBeFocused();

  await page.getByRole("button", { name: "Tất cả xã, phường" }).click();
  await expect(page.getByRole("combobox", { name: "Tìm xã, phường" })).toBeFocused();
});

test("refresh updates count and resets site list without duplicates while keeping filter and URL", async ({ page }) => {
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  const target = catalog.rows[0];
  let versionStep = 1;

  const sitesFor = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: `s-${i + 1}`,
      name: `Di tích Giả ${String(i + 1).padStart(2, "0")}`,
      slug: `di-tich-gia-${String(i + 1).padStart(2, "0")}`,
      introduction: "Dữ liệu giả.",
      coverImageUrl: null,
    }));

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, route => {
    const rows = catalog.rows.map((r, i) => (i === 0 ? { ...r, publishedSiteCount: versionStep === 1 ? 2 : 3 } : r));
    return route.fulfill({ json: { data: rows } });
  });
  await page.route(`${OFFLINE_ORIGIN}/api/communes/${target.slug}/sites*`, route => {
    const count = versionStep === 1 ? 2 : 3;
    return route.fulfill({
      json: {
        commune: { id: target.id, name: target.name, slug: target.slug },
        items: sitesFor(count),
        nextCursor: null,
      },
    });
  });
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );

  await page.goto("/");
  const searchbox = page.getByRole("combobox", { name: "Tìm xã, phường" });
  await searchbox.fill("gia 01");
  await expect(page.locator(".place")).toHaveCount(1);

  await page.getByRole("button", { name: `${target.name}, 2 di tích` }).click();
  await expect(page).toHaveURL(new RegExp(`\\?xa=${target.slug}$`));
  await expect(page.locator(".siteCard")).toHaveCount(2);

  versionStep = 2;
  const refreshBtn = page.getByRole("button", { name: "Làm mới dữ liệu" });
  await refreshBtn.click();

  await expect(page).toHaveURL(new RegExp(`\\?xa=${target.slug}$`));
  await expect(page.locator(".panelHead p")).toHaveText("3 di tích");
  await expect(page.locator(".siteCard")).toHaveCount(3);
  await expect(refreshBtn).toBeFocused();

  await page.getByRole("button", { name: "Tất cả xã, phường" }).click();
  await expect(page.getByRole("combobox", { name: "Tìm xã, phường" })).toHaveValue("gia 01");
  await expect(page.getByRole("button", { name: `${target.name}, 3 di tích` })).toBeVisible();
});

test("failed refresh keeps existing catalog and site panel until retry succeeds", async ({ page }) => {
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  const target = catalog.rows[0];
  let failRefresh = false;
  let updated = false;

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, route => {
    if (failRefresh) {
      return route.fulfill({ status: 503, json: {} });
    }
    const rows = catalog.rows.map((r, i) => (i === 0 ? { ...r, publishedSiteCount: updated ? 2 : 1 } : r));
    return route.fulfill({ json: { data: rows } });
  });
  await page.route(`${OFFLINE_ORIGIN}/api/communes/${target.slug}/sites*`, route => {
    const items = updated
      ? [
          { id: "s1", name: "Di tích Giả 01", slug: "di-tich-gia-01", introduction: null, coverImageUrl: null },
          { id: "s2", name: "Di tích Giả 02", slug: "di-tich-gia-02", introduction: null, coverImageUrl: null },
        ]
      : [{ id: "s1", name: "Di tích Giả 01", slug: "di-tich-gia-01", introduction: null, coverImageUrl: null }];
    return route.fulfill({
      json: {
        commune: { id: target.id, name: target.name, slug: target.slug },
        items,
        nextCursor: null,
      },
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: `${target.name}, 1 di tích` }).click();
  await expect(page.locator(".siteCard")).toHaveCount(1);

  failRefresh = true;
  await page.getByRole("button", { name: "Làm mới dữ liệu" }).click();
  await expect(page.getByText(/Đang giữ dữ liệu cũ chưa cập nhật/)).toBeVisible();
  await expect(page.locator(".siteCard")).toHaveCount(1);
  await expect(page.getByText("Di tích Giả 01")).toBeVisible();

  failRefresh = false;
  updated = true;
  await page.locator(".panel").getByRole("button", { name: "Thử lại" }).click();
  await expect(page.locator(".panelHead p")).toHaveText("2 di tích");
  await expect(page.locator(".siteCard")).toHaveCount(2);
});

test("refresh button blocks duplicate requests while refresh is pending", async ({ page }) => {
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  let holdRefresh = false;
  let refreshCalls = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, async route => {
    if (holdRefresh) {
      refreshCalls += 1;
      await gate;
    }
    await route.fulfill({ json: { data: catalog.rows } });
  });

  try {
    await page.goto("/");
    await expect(page.locator(".place")).toHaveCount(64);

    holdRefresh = true;
    const refreshBtn = page.getByRole("button", { name: "Làm mới dữ liệu" });
    await refreshBtn.click();
    await expect(page.getByRole("button", { name: "Đang làm mới…" })).toBeDisabled();
    await expect(page.locator(".panel")).toHaveAttribute("aria-busy", "true");
    expect(refreshCalls).toBe(1);

    release();
    await expect(page.getByRole("button", { name: "Làm mới dữ liệu" })).toBeEnabled();
  } finally {
    release();
  }
});

test("refresh mismatch fails closed and locks invalid data", async ({ page }) => {
  await disableWebGL(page);
  const catalog = makeSyntheticCatalog();
  let sendMismatch = false;

  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({
      json: sendMismatch
        ? { normalizedFile: "bad.geojson", boundaryVersion: "older" }
        : catalog.manifest,
    }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, route =>
    route.fulfill({ json: { data: catalog.rows } }),
  );

  await page.goto("/");
  await expect(page.locator(".place")).toHaveCount(64);

  sendMismatch = true;
  await page.getByRole("button", { name: "Làm mới dữ liệu" }).click();
  await expect(page.getByText(/không khớp/)).toBeVisible();
  await expect(page.locator(".place")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
});
