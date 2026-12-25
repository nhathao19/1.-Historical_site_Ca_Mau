import { expect, test } from "@playwright/test";
import { require as loadTs } from "tsx/cjs/api";
const { withFixture }: typeof import("../../auth-fixture") = loadTs("../../auth-fixture.ts", __filename);
const { withCommunes }: typeof import("../fixture") = loadTs("../fixture.ts", __filename);

test.use({ channel: "msedge" });
test("from admin editor to legacy and illustrated articles", async ({ page, baseURL }, info) => {
  test.setTimeout(95000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.name));
  await page.route("https://127.0.0.1:4444/**", async route => {
    const n = Number(route.request().url().slice(-1));
    await route.fulfill({ contentType: "image/svg+xml", body:
      '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="380"><rect width="100%" height="100%" fill="' +
      ["#123a70","#075aa8","#8b343b","#175e61"][n] + '"/><circle cx="480" cy="145" r="45" fill="#f4c44d"/>' +
      '<text x="480" y="268" fill="white" text-anchor="middle" font-size="32">TỆP KIỂM THỬ · 0' + (n+1) + '</text></svg>' });
  });
  async function shots(label: string) {
    for (const width of [1440,390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const img of await page.locator("article img").all()) {
        await img.scrollIntoViewIfNeeded();
        await expect.poll(() => img.evaluate(e => (e as HTMLImageElement).naturalWidth)).toBe(960);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(label + "-" + width + ".png"), fullPage: true });
    }
  }
  await withFixture(async (db, username, password) => {
    await withCommunes(db, async ([communeId], slug) => {
      await db.commune.update({ where: { id: communeId }, data: { name: "Xã thử nghiệm" } });
      const site = await db.site.create({ data: {
        communeId, slug, name: "Hành trình đọc tư liệu",
        introduction: "Bài kiểm thử bố cục. Đây là dữ liệu mẫu dùng để kiểm tra cách trình bày nội dung.",
        educationalValue: "Tập đọc và đối chiếu nguồn.\n\nNguồn tham khảo\nhttps://example.org/",
        milestones: { create: { title: "Đọc chú thích", sortOrder: 1, dateLabel: "Mốc thử", description: "Xem kỹ nguồn và chú thích khi đọc tư liệu." } },
      } });
      await page.goto("/di-tich/" + slug);
      await expect(page.locator("article footer a")).toHaveCount(1);
      await expect(page.locator("article li")).toHaveCount(1);
      await expect(page.locator("article figure")).toHaveCount(0);
      await shots("legacy");
      await db.siteMedia.createMany({ data: [0,1,2,3].map(displayOrder => ({
        siteId: site.id, displayOrder, status: "READY" as const, altText: "Mô tả " + displayOrder,
        mediaType: "IMAGE" as const, mimeType: "image/png", sizeBytes: 100, objectKey: slug + displayOrder,
      })) });
      const path = "/api/admin/sites/" + site.id;
      const data = { article: { sections: [], placements: [] } };
      expect((await page.request.patch(path, { data })).status()).toBe(401);
      await page.goto("/admin/login");
      await page.locator("#username").fill(username);
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Đăng nhập" }).click();
      await expect(page).toHaveURL(baseURL + "/admin");
      expect((await page.request.patch(path, { data, headers: { Origin: baseURL! } })).status()).toBe(403);
      await page.getByRole("button", { name: /Sửa Hành/ }).click();
      await page.getByRole("button", { name: /Tiểu sử di tích/ }).click();
      await expect(page.getByLabel("Tiêu đề phần")).toHaveValue("Tiểu sử di tích");
      await expect(page.getByRole("button", { name: /Tiểu sử di tích/ })).toHaveCount(0);
      await page.getByLabel("Tiêu đề phần").fill("Đọc hình ảnh trong bài viết");
      await page.getByLabel("Nội dung phần").fill("Đoạn đầu của bài thử.\n\nĐoạn tiếp theo có ký tự <script> để kiểm tra văn bản.");
      const files = page.locator(".placement");
      for (let i = 0; i < 4; i++) {
        const block = files.nth(i);
        await block.locator("select").selectOption({ index: i === 0 ? 1 : i === 1 ? 2 : 3 });
        await block.getByRole("textbox", { name: "Chú thích", exact: true }).fill("Chú thích " + (i + 1));
        await block.getByLabel(/Tác giả/).fill("Nhóm kiểm thử");
        await block.getByLabel(/Đường dẫn nguồn/).fill("https://example.org/test");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await files.last().getByText(/Lên/).click();
      await page.getByRole("button", { name: "Lưu thay đổi" }).click();
      await expect(page.getByText("Đã lưu thay đổi.")).toBeVisible();
      await page.goto("/di-tich/" + slug);
      await expect(page.locator("article figure")).toHaveCount(4);
      await expect(page.locator(".proseBlock p")).toHaveCount(2);
      await expect(page.locator(".proseBlock script")).toHaveCount(0);
      await expect(page.locator(".proseBlock figure")).toHaveCount(1);
      await expect(page.locator("article li figure")).toHaveCount(2);
      await expect(page.locator("li figcaption").first()).toContainText("Chú thích 4");
      await expect(page.locator("li img").first()).toHaveAttribute("alt", "Mô tả 3");
      await expect(page.locator("figure a").first()).toHaveAttribute("href", "https://example.org/test");
      await shots("article");
      expect(errors).toEqual([]);
    });
  });
});
