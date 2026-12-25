import type { Page } from "@playwright/test";
import {
  disableWebGL,
  expect,
  makeSyntheticSearchItems,
  mockSyntheticCatalog,
  OFFLINE_ORIGIN,
  test,
} from "./fixtures";

function parseRgb(raw: string): [number, number, number] {
  const match = raw.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return [0, 0, 0];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(parseRgb(fg));
  const l2 = relativeLuminance(parseRgb(bg));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

async function mockCommonPublicApis(page: Page) {
  await disableWebGL(page);
  await mockSyntheticCatalog(page);
  await page.route(`${OFFLINE_ORIGIN}/api/site-search*`, route =>
    route.fulfill({ json: { items: makeSyntheticSearchItems(2), total: 2 } }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/heritage-collections*`, route =>
    route.fulfill({
      json: {
        items: [
          {
            slug: "di-tich-gia-01",
            name: "Di tích Giả 01",
            introduction: "Mô tả giả chủ đề lịch sử.",
            commune: { slug: "xa-gia-01", name: "Xã Giả 01" },
            rank: "national",
            rankLabel: "Di tích quốc gia",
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
            introduction: "Mô tả giả chủ đề văn hóa.",
            commune: { slug: "xa-gia-02", name: "Xã Giả 02" },
            rank: "provincial",
            rankLabel: "Di tích cấp tỉnh",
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
            { value: "national", label: "Di tích quốc gia" },
            { value: "provincial", label: "Di tích cấp tỉnh" },
          ],
          themes: [
            { value: "history", label: "Lịch sử" },
            { value: "culture", label: "Văn hóa" },
          ],
        },
      },
    }),
  );
}

test("default light theme toggles to dark, persists on reload and across public navigation", async ({
  page,
}) => {
  await mockCommonPublicApis(page);
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const toggle = page.getByRole("button", { name: "Chuyển sang giao diện tối" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  await toggle.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Chuyển sang giao diện sáng" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await page.evaluate(() => localStorage.getItem("camau-theme"))).toBe("dark");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.goto("/tim-kiem");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await page.goto("/bo-suu-tap");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByText("Hiển thị 2 di tích đã xác minh trong bộ sưu tập.")).toBeVisible();
});

test("storage event syncs theme mode across tabs and blocked storage falls back safely", async ({
  page,
}) => {
  await mockCommonPublicApis(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // Confirm React has subscribed before checking a genuine browser storage event.
  await page.getByRole("button", { name: "Chuyển sang giao diện tối" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Chuyển sang giao diện sáng" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  const other = await page.context().newPage();
  const unexpected: string[] = [];
  const errors: string[] = [];
  other.on("pageerror", error => errors.push(error.message));
  other.on("console", message => {
    if (/hydration|hydrating|Minified React error/i.test(message.text())) errors.push(message.text());
  });
  try {
    await other.route("**/*", async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (!/^https?:$/.test(url.protocol)) return route.continue();
      if (url.origin !== OFFLINE_ORIGIN || request.method() !== "GET" || url.pathname.startsWith("/api/")) {
        unexpected.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await mockCommonPublicApis(other);
    await other.goto(OFFLINE_ORIGIN + "/");
    await expect(other.locator("html")).toHaveAttribute("data-theme", "light");
    await other.getByRole("button", { name: "Chuyển sang giao diện tối" }).click();
    await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.getByRole("button", { name: "Chuyển sang giao diện sáng" })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(unexpected).toEqual([]);
    expect(errors).toEqual([]);
  } finally { await other.close(); }

  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("Blocked", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: blocked,
        setItem: blocked,
        removeItem: blocked,
        clear: blocked,
        key: blocked,
        length: 0,
      },
      configurable: true,
    });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Chuyển sang giao diện tối" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("dark mode meets contrast ratios, honors reduced motion, and has no mobile overflow", async ({
  page,
}) => {
  await mockCommonPublicApis(page);
  await page.emulateMedia({ reducedMotion: "reduce" });

  await page.goto("/");
  await page.getByRole("button", { name: "Chuyển sang giao diện tối" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  const bodyColors = await page.evaluate(() => {
    const style = getComputedStyle(document.body);
    return { fg: style.color, bg: style.backgroundColor };
  });
  expect(contrastRatio(bodyColors.fg, bodyColors.bg)).toBeGreaterThanOrEqual(4.5);

  const transitionMs = await page.evaluate(() =>
    Number.parseFloat(getComputedStyle(document.body).transitionDuration),
  );
  expect(transitionMs).toBeLessThanOrEqual(0.001);

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of ["/", "/tim-kiem", "/bo-suu-tap"]) {
      await page.goto(route);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `dark overflow on ${route} at ${width}px`,
      ).toBe(true);
    }
  }
});
