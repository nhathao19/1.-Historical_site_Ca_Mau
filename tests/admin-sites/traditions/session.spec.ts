import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { require as loadTs } from "tsx/cjs/api";
import { originals } from "../../../src/modules/traditions/content";
const { withFixture }: typeof import("../../auth-fixture") = loadTs("../../auth-fixture.ts", __filename);
const { withCommunes }: typeof import("../fixture") = loadTs("../fixture.ts", __filename);
const { prepare }: typeof import("../../../scripts/editorial/pack") = loadTs("../../../scripts/editorial/pack.ts", __filename);
const { guard, testName }: typeof import("../../../scripts/auth-target") = loadTs("../../../scripts/auth-target.ts", __filename);

test.use({ channel: "msedge" });
test("tradition anchors, scoped admin and independent public articles", async ({ page, baseURL }, info) => {
  test.setTimeout(160000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.name));
  const root = "/api/admin/traditions";
  const headers = { Origin: baseURL!, "X-Admin-Request": "1" };
  const slug = "test-" + randomUUID();
  async function shots(name: string, selector: string) {
    for (const width of [1440,390]) {
      await page.setViewportSize({ width, height: 900 });
      const target = page.locator(selector);
      await expect(target).toBeVisible();
      for (const img of await target.locator("img").all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await target.screenshot({ path: info.outputPath(name + "-" + width + ".png") });
    }
  }

  await withFixture(async (db, username, password) => {
    if (await db.traditionArticle.count()) throw Error("DB test có chuyên đề");
    const ids: string[] = [];
    try {
      await page.goto("/truyen-thong#llvt-ca-mau");
      await expect(page.locator("#llvt-ca-mau blockquote")).toContainText("Quyết thắng");
      expect((await page.request.post(root, { data: {} })).status()).toBe(401);
      await page.goto("/admin/login");
      await page.locator("#username").fill(username);
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Đăng nhập" }).click();
      await expect(page).toHaveURL(baseURL + "/admin");
      expect((await page.request.post(root, { data: {}, headers: { Origin: baseURL! } })).status()).toBe(403);
      for (const edition of originals) {
        const res = await page.request.post(root, { headers, data: { edition } });
        expect(res.status()).toBe(201);
        ids.push((await res.json()).data.id);
      }
      const path = root + "/" + ids[0] + "/media/upload-intents";
      expect((await page.request.post(path, { headers, data: { siteId: ids[0] } })).status()).toBe(400);
      await page.getByRole("link", { name: "Chuyên đề truyền thống" }).click();
      await page.getByText("Tạo chuyên đề", { exact: false }).click();
      await page.getByLabel("Tiêu đề *", { exact: true }).fill("Bài thử độc lập");
      await page.getByLabel("Đường dẫn *").fill(slug);
      await page.getByLabel("Đoạn dẫn").fill("Đoạn thử");
      await page.getByLabel("Nguồn HTTPS").fill("https://example.org/");
      await page.getByLabel("Nội dung phần").fill("Bản thử");
      await page.getByText("Thêm mốc").click();
      await page.getByLabel("Tên mốc").fill("Mốc thử");
      await page.getByText("Lưu chuyên đề").click();
      await expect(page.getByText("Đã lưu chuyên đề.")).toBeVisible();
      const entry = await db.traditionArticle.findUniqueOrThrow({ where: { slug } });
      ids.push(entry.id);
      const file = await db.siteMedia.create({ data: { traditionId: entry.id, objectKey: slug,
        displayOrder: 0, status: "READY", mediaType: "IMAGE", mimeType: "image/png", sizeBytes: 68, altText: "Tệp thử" } });
      await page.route("https://127.0.0.1:4444/" + slug, route => route.fulfill({
        contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
      }));
      await page.getByText("Tải lại tư liệu").click();
      await page.locator(".placement select").selectOption({ label: "Sau mốc · Mốc thử" });
      await page.getByLabel("Chú thích").fill("Tệp thử sau mốc");
      await page.getByText("Lưu chuyên đề").click();
      await expect(page.getByText("Đã lưu chuyên đề.")).toBeVisible();
      await page.goto("/truyen-thong#" + slug);
      await expect(page.locator("#" + slug + " li figcaption")).toContainText("Tệp thử sau mốc");
      expect((await page.request.delete("/api/admin/media/" + file.id, { headers, data: {} })).status()).toBe(404);
      await page.goto("/admin?tab=traditions");
      page.once("dialog", dialog => dialog.accept());
      await page.locator(".bar").filter({ hasText: "Bài thử độc lập" }).getByText("Xóa chuyên đề").click();
      await expect(page.getByText(/Đã ẩn bài. Chờ/)).toBeVisible();
      await page.getByRole("button", { name: "Biên tập", exact: true }).first().click();
      await expect(page.getByText("Biên tập chuyên đề")).toBeVisible();
      await shots("admin", ".office");
      await page.goto("/truyen-thong#trung-doan-896");
      await expect(page.locator("#" + slug)).toHaveCount(0);
      for (const o of originals) {
        await expect(page.locator("#" + o.slug + " footer a")).toHaveCount(2);
        await shots(o.slug, "#" + o.slug);
      }
    } finally {
      await guard(db, testName);
      const where = { OR: [{ id: { in: ids } }, { slug }] };
      await db.siteMedia.deleteMany({ where: { tradition: { is: where } } });
      await db.traditionArticle.deleteMany({ where });
    }
    await withCommunes(db, async ([communeId], prefix) => {
      const pack = prepare("khu-luu-niem-nhac-si-cao-van-lau");
      const { milestones, article: rawArticle, ...fields } = pack.after;
      const article: import("../../../src/modules/sites/article").Article = rawArticle;
      await db.commune.update({ where: { id: communeId }, data: { name: pack.commune } });
      const row = await db.site.create({ data: {
        name: pack.name, ...fields, communeId, slug: prefix, milestones: { create: milestones },
      }, include: { milestones: { orderBy: { sortOrder: "asc" } } } });
      const dir = process.env.A12_PHOTO_DIR;
      if (dir) {
        const manifest = JSON.parse(readFileSync(join(dir,"manifest.json"), "utf8"));
        const names = ["cong.jpg", "vuon.jpg", "tuong.jpg"];
        const placements = [];
        for (const [displayOrder, name] of names.entries()) {
          const { source, caption, credit, altText, bytes } = manifest.files.find((f: { name: string }) => f.name === name);
          const objectKey = prefix + displayOrder;
          await page.route("https://127.0.0.1:4444/" + objectKey, r => r.fulfill({ path: join(dir, name), contentType: "image/jpeg" }));
          const m = await db.siteMedia.create({ data: { siteId: row.id, objectKey, status: "READY", altText,
            mimeType: "image/jpeg", mediaType: "IMAGE", displayOrder, sizeBytes: bytes } });
          const target = ["hero", "milestone:" + row.milestones[1].id, "section:" + article.sections[1].id][displayOrder];
          placements.push({ mediaId: m.id, source, caption, credit, target });
        }
        article.placements = placements;
      }
      await db.site.update({ where: { id: row.id }, data: { article } });
      await page.goto("/di-tich/" + prefix);
      await expect(page.locator("article h1")).toHaveText(pack.name);
      await expect(page.locator("article li")).toHaveCount(3);
      if (dir) await expect(page.locator("li figcaption")).toContainText("26/05/2014");
      await shots("heritage", "article");
    });
    expect(errors).toEqual([]);
  });
});
