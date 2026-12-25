import type { Page } from "@playwright/test";
import {
  disableWebGL,
  expect,
  makeSyntheticSearchItems,
  makeSyntheticSiteDetail,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

function mockEmptyCollections(page: Page) {
  return page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({
      json: {
        items: [],
        total: 0,
        filters: { commune: null, rank: null, theme: null },
        options: { communes: [], ranks: [], themes: [] },
      },
    }),
  );
}

function makeEnrichmentPayload() {
  return {
    items: [
      {
        slug: "di-tich-gia-01",
        name: "Di tích Giả 01",
        introduction: "Giới thiệu giả chủ đề lịch sử.",
        commune: { slug: "xa-gia-01", name: "Xã Giả 01" },
        rank: "national",
        rankLabel: "Cấp quốc gia",
        theme: "history",
        themeLabel: "Lịch sử",
        source: null,
        themeSource: null,
        rankNote: null,
        coverImageUrl: null,
      },
      {
        slug: "di-tich-gia-02",
        name: "Di tích Giả 02",
        introduction: "Giới thiệu giả chủ đề văn hóa.",
        commune: { slug: "xa-gia-02", name: "Xã Giả 02" },
        rank: "provincial",
        rankLabel: "Cấp tỉnh",
        theme: "culture",
        themeLabel: "Văn hóa",
        source: null,
        themeSource: null,
        rankNote: null,
        coverImageUrl: null,
      },
    ],
    total: 2,
    filters: { commune: null, rank: null, theme: null },
    options: {
      communes: [
        { slug: "xa-gia-01", name: "Xã Giả 01" },
        { slug: "xa-gia-02", name: "Xã Giả 02" },
      ],
      ranks: [
        { value: "national", label: "Cấp quốc gia" },
        { value: "provincial", label: "Cấp tỉnh" },
      ],
      themes: [
        { value: "history", label: "Lịch sử" },
        { value: "culture", label: "Văn hóa" },
      ],
    },
  };
}

test("home sidebar search replaces main CTA, navigates via Enter to /tim-kiem?q= and keeps header clean", async ({
  page,
}) => {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } }),
  );

  await page.goto("/");
  await expect(page.locator("header").getByRole("combobox")).toHaveCount(0);
  await expect(page.locator("header").getByRole("searchbox")).toHaveCount(0);

  const homeSearch = page.getByRole("combobox", { name: "Tìm xã, phường" });
  await expect(homeSearch).toBeVisible();
  await homeSearch.fill("Di tích Giả");
  await homeSearch.press("Enter");

  await expect(page).toHaveURL(/\/tim-kiem\?q=Di\+t%C3%ADch\+Gi%E1%BA%A3|\/tim-kiem\?q=Di%20t%C3%ADch%20Gi%E1%BA%A3/);
  const mobileMenu = page.getByRole("button", { name: "Mở menu điều hướng" });
  const mobile = await mobileMenu.isVisible();
  if (mobile) await mobileMenu.click();
  const nav = page.getByRole("navigation", { name: mobile ? "Điều hướng di động" : "Điều hướng chính" });
  await expect(nav.getByRole("link", { name: "Tìm di tích" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Bản đồ di tích" })).not.toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Truyền thống" })).not.toHaveAttribute("aria-current", "page");
});

test("invalid queries show validation message without sending API requests", async ({ page }) => {
  let requests = 0;
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    requests += 1;
    return route.fulfill({ json: { items: [], total: 0 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  const submit = page.getByRole("button", { name: "Tìm di tích" });

  await submit.click();
  await expect(page.getByText(/Vui lòng nhập từ khóa tìm kiếm/)).toBeVisible();

  await input.fill("a");
  await submit.click();
  await expect(page.getByText(/2 đến 100 ký tự/)).toBeVisible();

  // Wait past suggestion debounce to prove <2 chars never triggers live suggestion request.
  await page.waitForTimeout(350);
  expect(requests).toBe(0);
});

test("accented query with extra whitespace renders truthful count and direct links", async ({ page }) => {
  const items = makeSyntheticSearchItems(2);
  let seenQuery = "";
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    seenQuery = new URL(route.request().url()).searchParams.get("q") ?? "";
    return route.fulfill({ json: { items, total: items.length } });
  });

  await page.goto("/tim-kiem");
  await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("  Di   tích\tGiả  ");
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

test("23 results paginate locally as 20 + 3 with Xem thêm", async ({ page }) => {
  const items = makeSyntheticSearchItems(23);
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items, total: items.length } }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText(/23 di tích phù hợp.*20\/23/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(20);

  await page.getByRole("button", { name: /Xem thêm \(3 còn lại\)/ }).click();
  await expect(page.getByText(/23 di tích phù hợp.*23\/23/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(23);
});

test("empty search result shows distinct no-match state", async ({ page }) => {
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: [], total: 0 } }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("khong co");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByRole("heading", { name: "Không tìm thấy di tích phù hợp" })).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "Không tìm thấy di tích phù hợp với “khong co”." }),
  ).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" })).toHaveCount(0);
});

test("503 error preserves input and retry succeeds", async ({ page }) => {
  let attempt = 0;
  const items = makeSyntheticSearchItems(1);
  await mockEmptyCollections(page);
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
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  await input.fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText("Tạm thời quá tải.")).toBeVisible();
  await expect(input).toHaveValue("Di tích Giả");

  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText(/1 di tích phù hợp/)).toBeVisible();
  expect(attempt).toBe(2);
});

test("malformed response shows clear error without crashing and retry succeeds", async ({ page }) => {
  let attempt = 0;
  const items = makeSyntheticSearchItems(1);
  await mockEmptyCollections(page);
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
  await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();

  await expect(page.getByText(/Dữ liệu tìm kiếm không hợp lệ/)).toBeVisible();
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByText(/1 di tích phù hợp/)).toBeVisible();
  expect(attempt).toBe(2);
});

test("slow older query cannot overwrite newer query result", async ({ page }) => {
  let releaseOld!: () => void;
  const oldGate = new Promise<void>(resolve => {
    releaseOld = resolve;
  });

  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, async route => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    if (q === "cu cham") {
      await oldGate;
      await route
        .fulfill({
          json: { items: makeSyntheticSearchItems(1, "Kết quả Cũ"), total: 1 },
        })
        .catch(() => {});
      return;
    }
    await route.fulfill({
      json: { items: makeSyntheticSearchItems(1, "Kết quả Mới"), total: 1 },
    });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  const submit = page.getByRole("button", { name: "Tìm di tích" });

  await input.fill("cu cham");
  await submit.click();
  await expect(page.getByText("Đang tìm di tích…")).toBeVisible();

  await input.fill("moi nhanh");
  await submit.click();
  await expect(page.getByRole("link", { name: "Kết quả Mới 01" })).toBeVisible();

  releaseOld();
  await expect(page.getByRole("link", { name: "Kết quả Mới 01" })).toBeVisible();
  await expect(page.getByText("Kết quả Cũ 01")).toHaveCount(0);
});

test("duplicate submit of identical pending query does not send a second request", async ({ page }) => {
  let requests = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });

  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, async route => {
    requests += 1;
    await gate;
    await route.fulfill({ json: { items: makeSyntheticSearchItems(1), total: 1 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  const submit = page.getByRole("button", { name: "Tìm di tích" });

  await input.fill("Trung Lap");
  await submit.click();
  await expect(page.getByText("Đang tìm di tích…")).toBeVisible();
  await submit.click();
  expect(requests).toBe(1);

  release();
  await expect(page.getByText(/1 di tích phù hợp/)).toBeVisible();
});

test("clicking search result opens mocked article detail page offline", async ({ page }) => {
  const items = makeSyntheticSearchItems(1);
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items, total: 1 } }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/sites/di-tich-gia-01`, route =>
    route.fulfill({ json: makeSyntheticSiteDetail("di-tich-gia-01", "Di tích Giả 01") }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();
  await page.getByRole("link", { name: "Di tích Giả 01" }).click();

  await expect(page).toHaveURL(/\/di-tich\/di-tich-gia-01$/);
  await expect(page.getByRole("heading", { name: "Di tích Giả 01" })).toBeVisible();
});

test("live suggestions debounce ~250ms, cap at 6 items, and skip requests below 2 chars", async ({ page }) => {
  const queries: string[] = [];
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    queries.push(q);
    return route.fulfill({ json: { items: makeSyntheticSearchItems(9), total: 9 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });

  await input.fill("a");
  await page.waitForTimeout(320);
  expect(queries).toEqual([]);

  await input.fill("di");
  await input.fill("di ");
  await input.fill("di ti");
  await expect(page.getByRole("listbox", { name: "Gợi ý di tích" }).getByRole("option")).toHaveCount(6);
  expect(queries).toEqual(["di ti"]);
});

test("live suggestions race: slow older suggestion cannot overwrite newer suggestion", async ({ page }) => {
  let releaseOld!: () => void;
  const oldGate = new Promise<void>(resolve => {
    releaseOld = resolve;
  });

  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, async route => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    if (q === "cu") {
      await oldGate;
      await route
        .fulfill({ json: { items: makeSyntheticSearchItems(1, "Gợi ý Cũ"), total: 1 } })
        .catch(() => {});
      return;
    }
    await route.fulfill({ json: { items: makeSyntheticSearchItems(1, "Gợi ý Mới"), total: 1 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });

  await input.fill("cu");
  await page.waitForTimeout(300);
  await input.fill("moi");
  await expect(page.getByRole("option", { name: /Gợi ý Mới 01/ })).toBeVisible();

  releaseOld();
  await expect(page.getByRole("option", { name: /Gợi ý Mới 01/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /Gợi ý Cũ 01/ })).toHaveCount(0);
});

test("search keyboard navigation: Escape closes, ArrowDown + Enter opens site detail", async ({ page }) => {
  const items = makeSyntheticSearchItems(2);
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items, total: 2 } }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/sites/di-tich-gia-02`, route =>
    route.fulfill({ json: makeSyntheticSiteDetail("di-tich-gia-02", "Di tích Giả 02") }),
  );

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  await input.fill("Di tích");
  const listbox = page.getByRole("listbox", { name: "Gợi ý di tích" });
  await expect(listbox).toBeVisible();

  await input.press("Escape");
  await expect(listbox).toHaveCount(0);
  await expect(input).toHaveValue("Di tích");

  // ArrowDown after Escape reopens suggestions and highlights first option, next ArrowDown selects second
  await input.press("ArrowDown");
  await expect(listbox).toBeVisible();
  const firstOption = page.getByRole("option", { name: /Di tích Giả 01/ });
  await expect(firstOption).toHaveAttribute("aria-selected", "true");
  await input.press("ArrowDown");
  const secondOption = page.getByRole("option", { name: /Di tích Giả 02/ });
  await expect(secondOption).toHaveAttribute("aria-selected", "true");
  await input.press("Enter");

  await expect(page).toHaveURL(/\/di-tich\/di-tich-gia-02$/);
  await expect(page.getByRole("heading", { name: "Di tích Giả 02" })).toBeVisible();
});

test("ArrowDown quickly after Escape while suggestion fetch is pending reopens and selects first item on arrival", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => {
    release = resolve;
  });

  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, async route => {
    await gate;
    await route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  const listbox = page.getByRole("listbox", { name: "Gợi ý di tích" });

  await input.fill("Di tích");
  // Quickly Escape and press ArrowDown before debounce/delayed mock resolves
  await input.press("Escape");
  await expect(listbox).toHaveCount(0);

  await input.press("ArrowDown");
  await expect(listbox).toBeVisible();

  release();
  await expect(page.getByRole("option", { name: /Di tích Giả 01/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(input).toHaveAttribute("aria-expanded", "true");
});

test("suggestion soft error does not block full search submit", async ({ page }) => {
  let calls = 0;
  await mockEmptyCollections(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route => {
    calls += 1;
    if (calls === 1) {
      return route.fulfill({ status: 500, json: {} });
    }
    return route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } });
  });

  await page.goto("/tim-kiem");
  const input = page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" });
  await input.fill("Di tích");
  await expect(page.getByText(/Chưa tải được gợi ý trực tiếp/)).toBeVisible();

  await input.press("Enter");
  await expect(page.getByText(/2 di tích phù hợp/)).toBeVisible();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(2);
});

test("home explorer combines local commune and live site suggestions cleanly", async ({ page }) => {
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
    route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/sites/di-tich-gia-01`, route =>
    route.fulfill({ json: makeSyntheticSiteDetail("di-tich-gia-01", "Di tích Giả 01") }),
  );

  await page.goto("/");
  await expect(page.locator(".place")).toHaveCount(64);
  const homeSearch = page.getByRole("combobox", { name: "Tìm xã, phường" });

  // Selecting local commune suggestion calls existing choose()
  await homeSearch.fill("Xã Giả 01");
  await expect(page.getByRole("option", { name: /Xã Giả 01/ })).toBeVisible();
  await page.getByRole("option", { name: /Xã Giả 01/ }).click();
  await expect(page).toHaveURL(new RegExp(`\\?xa=${target.slug}$`));
  await expect(page.getByRole("heading", { name: target.name })).toBeVisible();

  // Go back to all communes and click a site suggestion
  await page.getByRole("button", { name: "Tất cả xã, phường" }).click();
  await homeSearch.fill("Di tích Giả");
  const siteOption = page.getByRole("option", { name: /Di tích Giả 01/ });
  await expect(siteOption).toBeVisible();
  await siteOption.click();

  await expect(page).toHaveURL(/\/di-tich\/di-tich-gia-01$/);
  await expect(page.getByRole("heading", { name: "Di tích Giả 01" })).toBeVisible();
});

test("search filters by location and topic from heritage collections and falls back gracefully on error", async ({
  page,
}) => {
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ json: makeEnrichmentPayload() }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } }),
  );

  await page.goto("/tim-kiem");
  await page.getByRole("button", { name: "Di tích Giả 01" }).click();
  await expect(page.getByText(/2 di tích phù hợp/)).toBeVisible();

  await page.getByRole("radio", { name: "Xã Giả 02" }).check();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Di tích Giả 02" })).toBeVisible();

  await page.getByRole("button", { name: "Đặt lại" }).click();
  await page.getByRole("radio", { name: "Lịch sử" }).check();
  await expect(page.getByRole("list", { name: "Kết quả tìm kiếm di tích" }).locator("li")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Di tích Giả 01" })).toBeVisible();

  // Verify enrichment failure fallback does not block full search
  await page.unroute(`${OFFLINE_ORIGIN}/api/heritage-collections*`);
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({ status: 503, json: {} }),
  );
  await page.goto("/tim-kiem");
  await expect(page.getByText(/Chưa tải được dữ liệu chủ đề/)).toBeVisible();
  await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
  await page.getByRole("button", { name: "Tìm di tích" }).click();
  await expect(page.getByText(/2 di tích phù hợp/)).toBeVisible();
});

test("no horizontal overflow at 390px and 320px viewports", async ({ page }) => {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);
  await mockEmptyCollections(page);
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
    await page.getByRole("combobox", { name: "Tên di tích hoặc xã, phường" }).fill("Di tích Giả");
    await page.getByRole("button", { name: "Tìm di tích" }).click();
    await expect(page.getByText(/3 di tích phù hợp/)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `search overflow at ${width}px`,
    ).toBe(true);
  }
});
