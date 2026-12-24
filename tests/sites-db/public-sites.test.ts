import { expect, test, vi } from "vitest";
import { GET as list } from "../../src/app/api/communes/[slug]/sites/route";
import { GET as detail } from "../../src/app/api/sites/[slug]/route";
import type { PrismaClient } from "../../src/generated/prisma/client";
import { withSites } from "./fixture";

const origin = "https://127.0.0.1:43105";
async function get(handler: typeof list, slug: string, query = "", status = 200) {
  const req = new Request("http://127.0.0.1/" + slug + query);
  const res = await handler(req, { params: Promise.resolve({ slug }) });
  expect(res.status).toBe(status);
  expect(res.headers.get("cache-control")).toBe("no-store");
  return res.json();
}

test("public route handlers against isolated PostgreSQL", () => withSites(async (fixture, url) => {
  const shared = globalThis as typeof globalThis & { communeDb?: PrismaClient };
  if (shared.communeDb) throw Error("Đã có kết nối khác.");
  vi.stubEnv("DATABASE_URL", url);
  vi.stubEnv("MEDIA_DELIVERY_ORIGIN", origin);
  try {
    const { communes: [active, empty, inactive], sites, media, milestones } = fixture;
    const { id, name, slug } = active;
    const commune = { id, name, slug };
    const publicUrl = (i: number) => origin + "/" + sites[0].id + "/" + encodeURIComponent("tệp " + i);
    const items = sites.slice(0, 21).map(({ id, name, slug, introduction }, i) => ({
      id, name, slug, introduction, coverImageUrl: i === 0 ? publicUrl(5) : null,
    }));
    const first = await get(list, slug);
    expect(first).toEqual({ commune, items: items.slice(0, 20), nextCursor: expect.any(String) });
    expect(await get(list, slug, "?cursor=" + first.nextCursor)).toEqual({
      commune, items: items.slice(20), nextCursor: null,
    });
    const small = await get(list, slug, "?limit=2");
    expect(small.items).toEqual(items.slice(0, 2));
    expect((await get(list, slug, "?limit=2&cursor=" + small.nextCursor)).items).toEqual(items.slice(2, 4));
    expect(await get(list, slug, "?limit=100")).toEqual({ commune, items, nextCursor: null });
    expect(await get(list, empty.slug)).toEqual({
      commune: { id: empty.id, name: empty.name, slug: empty.slug }, items: [], nextCursor: null,
    });
    for (const bad of [inactive.slug, "missing"]) {
      expect((await get(list, bad, "", 404)).error.code).toBe("NOT_FOUND");
    }
    for (const bad of [sites[21].slug, sites[22].slug, "missing"]) {
      expect((await get(detail, bad, "", 404)).error.code).toBe("NOT_FOUND");
    }
    const data = (i: number) => ({
      id: sites[i].id, name: sites[i].name, slug: sites[i].slug, introduction: sites[i].introduction,
      address: null, educationalValue: null, commune: { slug, name },
    });
    expect(await get(detail, sites[0].slug)).toEqual({ data: {
      ...data(0),
      milestones: [1, 0].map(i => ({
        id: milestones[i].id, sortOrder: milestones[i].sortOrder, title: milestones[i].title,
        dateLabel: null, description: null,
      })),
      media: [3, 5, 4, 6].map(i => ({
        id: media[i].id, type: media[i].mediaType, url: publicUrl(i),
        altText: media[i].altText, displayOrder: media[i].displayOrder,
      })),
    } });
    for (const value of [undefined, "", "http://127.0.0.1", origin + "/path"]) {
      vi.stubEnv("MEDIA_DELIVERY_ORIGIN", value);
      const query = "?url=" + encodeURIComponent(origin);
      expect(await get(detail, sites[1].slug)).toEqual({ data: { ...data(1), milestones: [], media: [] } });
      expect((await get(list, empty.slug)).items).toEqual([]);
      expect((await get(list, slug, query, 503)).error.code).toBe("STORAGE_UNAVAILABLE");
      expect((await get(detail, sites[0].slug, query, 503)).error.code).toBe("STORAGE_UNAVAILABLE");
    }
  } finally {
    vi.unstubAllEnvs();
    const db = Reflect.get(globalThis, "communeDb") as PrismaClient | undefined;
    delete shared.communeDb;
    await db?.$disconnect();
  }
}), 30000);
