import { test as base, expect, type Page, type Route } from "@playwright/test";
import { version, type Boundaries, type Commune } from "../../src/modules/learning/catalog";
import type { SearchItem } from "../../src/modules/learning/site-search-validation";

export const OFFLINE_ORIGIN = "http://127.0.0.1:43119";

export type OfflineTestState = {
  errors: string[];
  blockedRequests: string[];
};

export const test = base.extend<{ publicOfflineGuard: OfflineTestState }>({
  publicOfflineGuard: [
    async ({ page }, runFixture) => {
      const state: OfflineTestState = { errors: [], blockedRequests: [] };

      page.on("pageerror", err => {
        state.errors.push("pageerror: " + err.message.slice(0, 160));
      });
      page.on("console", msg => {
        if (/hydration|hydrating|Minified React error/i.test(msg.text())) {
          state.errors.push("console: " + msg.text().slice(0, 160));
        }
      });

      await page.route("**/*", async (route: Route) => {
        const req = route.request();
        const rawUrl = req.url();
        if (!/^https?:/.test(rawUrl)) {
          return route.continue();
        }
        const parsed = new URL(rawUrl);
        if (parsed.origin !== OFFLINE_ORIGIN) {
          state.blockedRequests.push(`external:${parsed.origin}${parsed.pathname}`);
          return route.abort();
        }
        if (req.method() !== "GET") {
          state.blockedRequests.push(`method:${req.method()}:${parsed.pathname}`);
          return route.abort();
        }
        if (parsed.pathname.startsWith("/api/")) {
          state.blockedRequests.push(`unmocked-api:${parsed.pathname}`);
          return route.abort();
        }
        return route.continue();
      });

      await runFixture(state);
      expect(state.errors, "unexpected page/console errors").toEqual([]);
      expect(state.blockedRequests, "unexpected network/API requests").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value(this: HTMLCanvasElement, type: string, ...args: unknown[]) {
        return type === "webgl2" || type === "webgl"
          ? null
          : Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
}

function squareRing(x: number, y: number, size: number): [number, number][] {
  return [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ];
}

export function makeSyntheticCatalog(): {
  manifest: { normalizedFile: string; boundaryVersion: string };
  rows: Commune[];
  geo: Boundaries;
} {
  const rows: Commune[] = [];
  const features: Boundaries["features"] = [];

  for (let i = 0; i < 64; i++) {
    const num = String(i + 1).padStart(2, "0");
    const code = String(90001 + i);
    const name = `Xã Giả ${num}`;
    const slug = `xa-gia-${num}`;
    rows.push({
      id: `commune-${code}`,
      sourceCode: code,
      boundaryVersion: version,
      name,
      slug,
      publishedSiteCount: i === 0 ? 3 : 0,
    });

    const baseX = 104.5 + (i % 8) * 0.1;
    const baseY = 8.5 + Math.floor(i / 8) * 0.1;
    // First 24 features are MultiPolygon with 2 parts each (48) + 40 Polygon (40) = 88 parts total.
    const geometry: Boundaries["features"][number]["geometry"] =
      i < 24
        ? {
            type: "MultiPolygon",
            coordinates: [
              [squareRing(baseX, baseY, 0.02)],
              [squareRing(baseX + 0.03, baseY, 0.02)],
            ],
          }
        : {
            type: "Polygon",
            coordinates: [squareRing(baseX, baseY, 0.02)],
          };

    features.push({
      type: "Feature",
      properties: { code, name },
      geometry,
    });
  }

  return {
    manifest: { normalizedFile: version + ".geojson", boundaryVersion: version },
    rows,
    geo: { type: "FeatureCollection", features },
  };
}

export async function mockSyntheticCatalog(page: Page) {
  const catalog = makeSyntheticCatalog();
  await page.route(`${OFFLINE_ORIGIN}/geo/manifest.json`, route =>
    route.fulfill({ json: catalog.manifest }),
  );
  await page.route(`${OFFLINE_ORIGIN}/geo/${catalog.manifest.normalizedFile}`, route =>
    route.fulfill({ json: catalog.geo }),
  );
  await page.route(`${OFFLINE_ORIGIN}/api/communes`, route =>
    route.fulfill({ json: { data: catalog.rows } }),
  );
  return catalog;
}

export function makeSyntheticSearchItems(count: number, prefix = "Di tích Giả"): SearchItem[] {
  return Array.from({ length: count }, (_, i) => {
    const num = String(i + 1).padStart(2, "0");
    return {
      name: `${prefix} ${num}`,
      slug: `di-tich-gia-${num}`,
      commune: {
        name: `Xã Giả ${String((i % 5) + 1).padStart(2, "0")}`,
        slug: `xa-gia-${String((i % 5) + 1).padStart(2, "0")}`,
      },
    };
  });
}

export function makeSyntheticSiteDetail(slug: string, name = "Di tích Giả 01") {
  return {
    data: {
      id: `site-${slug}`,
      name,
      slug,
      commune: { name: "Xã Giả 01", slug: "xa-gia-01" },
      address: "Địa chỉ giả kiểm thử",
      introduction: "Đoạn giới thiệu giả phục vụ kiểm thử offline.",
      educationalValue: "Giá trị giáo dục giả phục vụ kiểm thử offline.",
      milestones: [
        {
          id: "m1",
          sortOrder: 1,
          dateLabel: "Mốc giả 1",
          title: "Sự kiện kiểm thử",
          description: "Mô tả giả.",
        },
      ],
      media: [],
    },
  };
}
