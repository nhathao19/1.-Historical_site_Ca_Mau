import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { require as loadTs } from "tsx/cjs/api";
import type { Article } from "../../../src/modules/sites/article";
import { originals } from "../../../src/modules/traditions/content";

const { expansion }: typeof import("../../../scripts/editorial/expansion") =
  loadTs("../../../scripts/editorial/expansion.ts", __filename);
const { rehearse }: typeof import("../../../scripts/editorial/rehearse") =
  loadTs("../../../scripts/editorial/rehearse.ts", __filename);
const { validateSnapshot }: typeof import("../../../src/modules/communes/boundary-validation") =
  loadTs("../../../src/modules/communes/boundary-validation.ts", __filename);
const { guard, targetUrl, testName }: typeof import("../../../scripts/auth-target") =
  loadTs("../../../scripts/auth-target.ts", __filename);
const { createClient }: typeof import("../../../src/server/persistence/prisma") =
  loadTs("../../../src/server/persistence/prisma.ts", __filename);
const { patchSite }: typeof import("../../../src/modules/sites/admin-sites") =
  loadTs("../../../src/modules/sites/admin-sites.ts", __filename);
const { patchInput }: typeof import("../../../src/modules/sites/admin-input") =
  loadTs("../../../src/modules/sites/admin-input.ts", __filename);
const { publish }: typeof import("../../../src/modules/traditions/service") =
  loadTs("../../../src/modules/traditions/service.ts", __filename);
const { editionInput }: typeof import("../../../src/modules/traditions/input") =
  loadTs("../../../src/modules/traditions/input.ts", __filename);

test.use({ channel: "msedge" });
test("reviewed content replay, rollback, media and responsive reading", async ({ page }, info) => {
  test.skip(!process.env.A123_REVIEW, "Requires local reviewed documents");
  test.setTimeout(140000);
  const root = process.env.A123_REVIEW!;
  const plan = expansion(root);
  const db = createClient(targetUrl(testName));
  const areas = validateSnapshot().map(a => ({ ...a, id: randomUUID() }));
  const ids = originals.map(() => randomUUID());
  const files: string[] = [];
  const problems: string[] = [];
  page.on("pageerror", e => problems.push(e.name));
  let inserted = false;
  try {
    await guard(db,testName);
    expect(await db.commune.count() + await db.traditionArticle.count() + await db.admin.count()).toBe(0);
    await db.$transaction(async tx => {
      await tx.commune.createMany({ data: areas });
      for (const { slug, name, code, base } of plan.updates) {
        const { milestones, ...fields } = base;
        await tx.site.create({ data: { slug, name, ...fields, communeId: areas.find(a => a.sourceCode === code)!.id,
          milestones: { create: milestones } } });
      }
      await tx.traditionArticle.createMany({ data: originals.map((o,i) => ({ ...o, id: ids[i] })) });
    });
    inserted = true;
    const old = await db.site.findUniqueOrThrow({ where: { slug: plan.updates[0].slug }, include: { milestones: true } });
    const oldFile = randomUUID();
    files.push(oldFile);
    const existing = { mediaId: oldFile, caption: "Tệp kiểm thử cũ", credit: "", source: "", target: "milestone:" + old.milestones[0].id };
    await db.siteMedia.create({ data: { id: oldFile, siteId: old.id, status: "READY", mediaType: "IMAGE", mimeType: "image/png",
      objectKey: oldFile, sizeBytes: 68, displayOrder: 0 } });
    await patchSite(db, old.id, patchInput({ article: { ...plan.updates[0].base.article, placements: [existing] } }));
    const run = () => rehearse(db,root,plan.hash);
    await expect(rehearse(db,root,"invalid")).rejects.toThrow("Sai mã");
    await db.traditionArticle.update({ where: { id: ids[0] }, data: { lead: "Nội dung khác" } });
    await expect(run()).rejects.toThrow("Chuyên đề đã biên tập");
    expect(await db.site.count()).toBe(3);
    expect(await db.siteMilestone.count()).toBe(15);
    await db.traditionArticle.update({ where: { id: ids[0] }, data: { lead: originals[0].lead } });
    expect(await run()).toEqual({ created: 6, supplemented: 3, editions: 1, skipped: 0 });
    const preserved896 = await db.traditionArticle.findUniqueOrThrow({ where: { id: ids[1] } });
    expect(preserved896.lead).toBe(originals[1].lead);
    const fresh = await db.site.findUniqueOrThrow({ where: { id: old.id }, include: { milestones: true } });
    expect((fresh.article as Article).placements).toEqual([existing]);
    expect(fresh.milestones.map(m => m.id)).toEqual(expect.arrayContaining(old.milestones.map(m => m.id)));
    expect(await db.siteMilestone.count()).toBe(44);
    // READY fixture rows only, served by Playwright. No real storage or persistent uploads.
    for (const slug of new Set(plan.photos.map(p => p.slug))) {
      const site = await db.site.findUnique({ where: { slug } });
      const edition = await db.traditionArticle.findUnique({ where: { slug } });
      const article = (site ?? edition)!.article as Article;
      for (const photo of plan.photos.filter(p => p.slug === slug)) {
        const mediaId = randomUUID();
        files.push(mediaId);
        await page.route("https://127.0.0.1:4444/" + mediaId, route =>
          route.fulfill({ path: join(root,photo.path), contentType: "image/jpeg" }));
        await db.siteMedia.create({ data: {
          id: mediaId, ...(site ? { siteId: site.id } : { traditionId: edition!.id }),
          mediaType: "IMAGE", mimeType: "image/jpeg", status: "READY", altText: photo.caption,
          sizeBytes: photo.bytes, displayOrder: files.length, objectKey: mediaId,
        } });
        const { target, source, credit, caption } = photo;
        article.placements.push({ mediaId, target, source, credit, caption });
      }
      if (site) await patchSite(db,site.id,patchInput({ article }));
      else if (edition) await publish(db,editionInput({ ...plan.editions.find(e => e.slug === slug), article }),
        { id: edition.id, version: edition.updatedAt.toISOString() });
    }
    expect(await run()).toEqual({ created: 0, supplemented: 0, editions: 0, skipped: 10 });
    for (const slug of [plan.sites[0].slug,...plan.editions.map(e => e.slug)]) {
      const site = slug === plan.sites[0].slug;
      await page.goto(site ? "/di-tich/" + slug : "/truyen-thong#" + slug);
      const reader = page.locator(site ? "article" : "#" + slug);
      await expect(reader.locator("figure")).toHaveCount(plan.photos.filter(p => p.slug === slug).length);
      for (const width of [1440,390]) {
        await page.setViewportSize({ width, height: 900 });
        for (const img of await reader.locator("img").all()) {
          await img.scrollIntoViewIfNeeded();
          await expect.poll(() => img.evaluate(e => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const height = await reader.locator(".heroPhoto img").evaluate(e => e.clientHeight);
        if (width === 1440) expect(height).toBeLessThanOrEqual(585);
        await reader.screenshot({ path: info.outputPath(slug + "-" + width + ".png") });
      }
      await reader.locator("summary").click();
      await reader.locator(".storyIndex a").first().click();
      await expect(reader.locator(".proseBlock").first()).toBeInViewport();
      await reader.locator(".citations a").first().click();
      await expect(reader.locator("footer a:target")).toBeInViewport();
    }
    expect(problems).toEqual([]);
  } finally {
    try {
      if (inserted) {
        await guard(db,testName);
        await db.$transaction([
          db.siteMedia.deleteMany({ where: { id: { in: files } } }),
          db.traditionArticle.deleteMany({ where: { id: { in: ids } } }),
          db.site.deleteMany({ where: { slug: { in: [...plan.sites,...plan.updates].map(s => s.slug) },
            communeId: { in: areas.map(a => a.id) } } }),
          db.commune.deleteMany({ where: { id: { in: areas.map(a => a.id) } } }),
        ]);
        expect(await db.commune.count() + await db.site.count() + await db.siteMilestone.count() +
          await db.siteMedia.count() + await db.traditionArticle.count()).toBe(0);
      }
    } finally { await db.$disconnect(); }
  }
});
