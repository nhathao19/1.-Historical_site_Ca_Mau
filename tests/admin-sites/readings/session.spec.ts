import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { require as loadTs } from "tsx/cjs/api";

const { planAll, seedPreview }: typeof import("../../../scripts/editorial/pack") =
  loadTs("../../../scripts/editorial/pack.ts", __filename);
const { validateSnapshot }: typeof import("../../../src/modules/communes/boundary-validation") =
  loadTs("../../../src/modules/communes/boundary-validation.ts", __filename);
const { guard, targetUrl, testName }: typeof import("../../../scripts/auth-target") =
  loadTs("../../../scripts/auth-target.ts", __filename);
const { createClient }: typeof import("../../../src/server/persistence/prisma") =
  loadTs("../../../src/server/persistence/prisma.ts", __filename);

test.use({ channel: "msedge", launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } });

test("isolated map, both learning anchors and all seven editorial layouts", async ({ page }) => {
  test.setTimeout(120000);
  const db = createClient(targetUrl(testName));
  const areas = validateSnapshot().map(a => ({ ...a, id: randomUUID() }));
  const seeds = seedPreview();
  const { updates, additions } = planAll(seeds, areas);
  const stories = [...updates.map(({ slug, data }, i) => ({
    name: seeds[i].name, slug, data, communeId: areas.find(a => a.sourceCode === seeds[i].commune.sourceCode)!.id,
  })), ...additions].map(s => ({ ...s, id: randomUUID() }));
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.name));
  let inserted = false;
  try {
    await guard(db, testName);
    if (await db.commune.count() || await db.traditionArticle.count()) throw Error("DB test không trống.");
    await db.$transaction(async tx => {
      await tx.commune.createMany({ data: areas });
      for (const { id, name, slug, data, communeId } of stories) {
        const { milestones, ...fields } = data;
        await tx.site.create({ data: { id, name, slug, communeId, ...fields,
          milestones: { create: milestones.map(m => ({ ...m, id: randomUUID() })) } } });
      }
    });
    inserted = true;
    await page.goto("/");
    await expect(page.locator(".atlas")).toHaveAttribute("data-state", "ready", { timeout: 30000 });
    await expect(page.locator(".place")).toHaveCount(64);
    await page.getByRole("combobox", { name: "Tìm xã, phường" }).fill("phuong tan thanh");
    await page.locator(".place").click();
    await expect(page.locator(".unitReadings a")).toHaveCount(2);
    await page.locator("a[href='/truyen-thong#trung-doan-896']").first().click();
    await expect(page.locator("#trung-doan-896 h2").first()).toHaveText("Trung đoàn Bộ binh 896");
    const cards = page.getByRole("navigation", { name: "Mục lục chuyên đề" }).getByRole("link");
    await expect(cards).toHaveCount(2);
    await expect(cards.first()).toHaveAttribute("href", "#llvt-ca-mau");
    await expect(cards.last()).toHaveAttribute("href", "#trung-doan-896");
    async function checkLayout(selector: string) {
      for (const width of [1440, 1280, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        const boxes = await page.locator(selector).evaluateAll(nodes => nodes.slice(0, 2).map(node => {
          const { top, left, right, bottom } = node.getBoundingClientRect();
          return { top, left, right, bottom };
        }));
        expect(boxes).toHaveLength(2);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        if (width >= 1280) expect(boxes[1].left).toBeGreaterThan(boxes[0].right);
        else expect(boxes[1].top).toBeGreaterThan(boxes[0].bottom);
      }
    }
    await checkLayout(".editionIndex > a");
    await page.locator(".editionIndex a").first().click();
    await expect(page).toHaveURL(/#llvt-ca-mau$/);
    await expect(page.locator("#llvt-ca-mau blockquote")).toContainText("Quyết thắng");
    for (const story of stories) {
      await page.goto("/di-tich/" + story.slug);
      await expect(page.locator("article h1")).toHaveText(story.name);
      await expect(page.locator(".proseBlock")).toHaveCount(3);
      if (story === stories[0]) {
        await expect(page.locator("article aside .proseBlock h2")).toHaveText("Tiểu sử di tích");
        await checkLayout("article aside, article aside + div");
        await page.setViewportSize({ width: 1280, height: 900 });
      }
      await expect(page.locator(".chronicle li")).toHaveCount(story.data.milestones.length);
      await expect(page.locator("article footer a").first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  } finally {
    try {
      if (inserted) {
        await guard(db, testName);
        await db.$transaction([
          db.site.deleteMany({ where: { id: { in: stories.map(s => s.id) } } }),
          db.commune.deleteMany({ where: { id: { in: areas.map(a => a.id) } } }),
        ]);
        expect(await db.commune.count() + await db.site.count() + await db.siteMilestone.count() +
          await db.siteMedia.count() + await db.traditionArticle.count() + await db.admin.count()).toBe(0);
      }
    } finally { await db.$disconnect(); }
  }
});
