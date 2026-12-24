import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { require as loadTs } from "tsx/cjs/api";
import { fixtures } from "./fixtures";

const { withFixture }: typeof import("../auth-fixture") = loadTs("../auth-fixture.ts", __filename);
const { guard, testName }: typeof import("../../scripts/auth-target") = loadTs("../../scripts/auth-target.ts", __filename);
const { validateSnapshot }: typeof import("../../src/modules/communes/boundary-validation") =
  loadTs("../../src/modules/communes/boundary-validation.ts", __filename);

test("A09 · đăng nhập, quản lý di tích và tư liệu trên R2 cục bộ", async ({ page }, testInfo) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.name));
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const field = (name: string) => page.locator(".editForm [name=" + name + "]");
  const rows = page.locator("tbody tr");
  const dialog = (accept = true) => page.once("dialog", d => accept ? d.accept() : d.dismiss());
  async function capture(width: number, label: string) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : width === 1280 ? 720 : 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: testInfo.outputPath(label + "-" + width + ".png") });
  }
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  const { image, video } = await fixtures(page);
  await withFixture(async (db, username, password) => {
    const areas = validateSnapshot().map(area => ({ ...area, id: randomUUID() }));
    const area = areas.find(a => a.sourceCode === "32104")!;
    const prefix = "a09-" + randomUUID();
    const slug = prefix + "-site";
    const name = "Điểm tham quan thử nghiệm";
    await guard(db, testName);
    await db.commune.createMany({ data: areas });
    try {
      await page.locator("#username").fill(username);
      await page.locator("#password").fill(password);
      await button("Đăng nhập").click();
      await expect(page).toHaveURL(/\/admin$/);
      await expect(page.locator(".filters option")).toHaveCount(65);
      await expect(page.getByText("Không có di tích phù hợp.")).toBeVisible();
      await db.site.createMany({ data: areas.filter(a => a.id !== area.id).slice(0, 21).map((a, i) => ({
        communeId: a.id, name: "Di tích thử nghiệm " + (i + 1), slug: prefix + "-" + i,
      })) });
      await button("Đặt lại").click();
      await expect(rows).toHaveCount(20);
      await capture(1280, "list");
      await button("Xem thêm").click();
      await expect(rows).toHaveCount(21);
      await capture(390, "list");
      await page.getByRole("searchbox").fill("thử nghiệm 12");
      await expect(rows).toHaveCount(1);
      await page.locator(".filters select").selectOption(area.id);
      await expect(rows).toHaveCount(0);
      await button("Đặt lại").click();
      await expect(rows).toHaveCount(20);
      console.log("Login, 64 communes, pagination, search and filters OK");

      await button("Thêm di tích").focus();
      await page.keyboard.press("Enter");
      await field("name").fill("   ");
      await field("communeId").selectOption(area.id);
      await field("slug").fill(prefix + "-0");
      await field("address").fill("Địa chỉ tạm");
      await button("Tạo di tích").click();
      await expect(page.locator(".invalid")).toContainText("Không được để trống");
      await field("name").fill(name);
      const conflict = page.waitForResponse(r => r.request().method() === "POST" && r.url().endsWith("/api/admin/sites"));
      await button("Tạo di tích").click();
      expect((await conflict).status()).toBe(409);
      await expect(field("address")).toHaveValue("Địa chỉ tạm");
      await field("slug").fill(slug);
      for (const title of ["Mốc sau", "Mốc trước"]) {
        await button(/Thêm mốc/).click();
        await page.locator(".point input[id]").last().fill(title);
      }
      const orders = page.locator(".point input[type=number]");
      await orders.first().fill("1");
      await button("Tạo di tích").click();
      await expect(page.locator(".invalid")).toContainText("không trùng");
      await orders.first().fill("9");
      await button("Tạo di tích").click();
      await expect(page.getByText("Chỉnh sửa di tích")).toBeVisible();
      await expect(page.locator("#point-0")).toHaveValue("Mốc trước");
      const site = await db.site.findUniqueOrThrow({ where: { slug } });
      const milestones = () => db.siteMilestone.findMany({ where: { siteId: site.id }, orderBy: { sortOrder: "asc" } });
      const before = await milestones();
      await field("address").fill("");
      const patch = page.waitForRequest(r => r.method() === "PATCH");
      await button("Lưu thay đổi").click();
      const body = (await patch).postDataJSON();
      expect(body.address).toBeNull();
      expect("slug" in body || "milestones" in body).toBe(false);
      await expect(page.getByText("Đã lưu thay đổi.")).toBeVisible();
      expect(await milestones()).toEqual(before);
      await field("introduction").fill("Bản nháp");
      await db.site.update({ where: { id: site.id, slug }, data: { introduction: "Phiên khác" } });
      await button("Lưu thay đổi").click();
      await expect(page.locator(".editForm [role=alert]")).toContainText("Bản nháp vẫn còn");
      dialog(false);
      await button("Tải lại di tích").click();
      await expect(field("introduction")).toHaveValue("Bản nháp");
      dialog();
      await button("Tải lại di tích").click();
      await expect(field("introduction")).toHaveValue("Phiên khác");
      await page.locator("#point-0").fill("Đổi tiêu đề");
      dialog();
      await button("Xóa mốc").last().click();
      await button("Lưu thay đổi").click();
      await expect(page.getByText("Đã lưu thay đổi.")).toBeVisible();
      expect((await milestones()).map(m => m.title)).toEqual(["Đổi tiêu đề"]);
      dialog();
      await button("Xóa mốc").click();
      await button("Lưu thay đổi").click();
      await expect(page.getByText("Lưu sẽ xóa tất cả mốc lịch sử.")).toHaveCount(0);
      expect(await milestones()).toEqual([]);
      console.log("400, 409, create, update, stale draft, milestones OK");

      const files = page.locator(".fileRow");
      const upload = async (data: number[], file: string, mimeType: string) => {
        await page.locator("input[type=file]").setInputFiles({ name: file, mimeType, buffer: Buffer.from(data) });
        await button("Tải tệp lên").click();
        await expect(button("Tải tệp lên")).toBeEnabled();
      };
      await upload([1], "demo.txt", "text/plain");
      await expect(page.locator(".mediaPanel [role=alert]")).toContainText("không được hỗ trợ");
      await page.locator("input[type=file]").setInputFiles({
        name: "large.png", mimeType: "image/png", buffer: Buffer.alloc(10485761),
      });
      await button("Tải tệp lên").click();
      await expect(page.locator(".mediaPanel [role=alert]")).toContainText("vượt giới hạn");
      await upload(image, "demo.png", "image/png");
      await expect(files).toHaveCount(1);
      const alt = files.locator("[name=altText]");
      await alt.fill("Bản nháp ảnh");
      await db.siteMedia.updateMany({ where: { siteId: site.id }, data: { altText: "Phiên khác" } });
      await button("Lưu tư liệu").click();
      await expect(page.locator(".mediaPanel [role=alert]")).toContainText("Tư liệu đã thay đổi");
      await expect(alt).toHaveValue("Bản nháp ảnh");
      dialog(false);
      await button(/Danh sách di tích/).click();
      await expect(alt).toHaveValue("Bản nháp ảnh");
      dialog();
      await button("Tải lại tư liệu").click();
      await expect(alt).toHaveValue("Phiên khác");
      await alt.fill("Ảnh minh họa thử nghiệm");
      await files.locator("[name=displayOrder]").fill("7");
      await button("Lưu tư liệu").click();
      await expect(page.getByText("Đã cập nhật tư liệu.")).toBeVisible();
      await upload(video, "demo.webm", "video/webm");
      await expect(files.getByText("Sẵn sàng")).toHaveCount(2);
      await capture(1440, "edit");
      await page.locator(".fileRow").first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath("media-1440.png") });
      await capture(390, "edit");
      const reader = await page.context().newPage();
      await reader.goto("/di-tich/" + slug);
      await expect(reader.getByAltText("Ảnh minh họa thử nghiệm")).toBeVisible();
      await expect.poll(() => reader.locator("img[alt='Ảnh minh họa thử nghiệm']").evaluate(el => (el as HTMLImageElement).naturalWidth)).toBe(192);
      await reader.locator("video").evaluate(async (el: HTMLVideoElement) => { el.muted = true; await el.play(); });
      await expect.poll(() => reader.locator("video").evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0);
      await reader.close();
      const cover = async () => (await (await page.request.get("/api/communes/" + area.slug + "/sites")).json()).items[0].coverImageUrl;
      expect(!!(await cover())).toBe(true);
      console.log("413, 415, image + silent video READY, metadata, public cover and playback OK");

      async function pending(label: string) {
        const res = page.waitForResponse(r => r.request().method() === "DELETE");
        await button(label).click();
        expect((await res).status()).toBe(202);
      }
      dialog();
      await files.filter({ has: page.locator("img") }).getByText("Xóa tệp").click();
      await expect(page.getByText("Đang chờ xóa", { exact: true })).toBeVisible();
      expect(await cover()).toBeNull();
      await pending("Thử xóa lại");
      // Only state presentation uses staged rows. The actual PNG and WebM passed through signed PUT.
      for (const status of ["PENDING", "FAILED"] as const) {
        await db.siteMedia.create({ data: {
          siteId: site.id, objectKey: "media/" + randomUUID(), status, mediaType: "IMAGE",
          mimeType: "image/png", sizeBytes: BigInt(1), displayOrder: 8,
        } });
      }
      await button("Tải lại tư liệu").click();
      await expect(files.getByText("Xác minh thất bại")).toBeVisible();
      await button("Xác minh lại").click();
      await expect(page.locator(".mediaPanel [role=alert]")).toContainText("Chưa tìm thấy tệp");
      expect(await cover()).toBeNull();
      await button(/Danh sách di tích/).click();
      await page.locator(".filters select").selectOption(area.id);
      await expect(rows).toHaveCount(1);
      dialog(false);
      await button("Xóa " + name).click();
      await button("Sửa " + name).click();
      await expect(field("name")).toHaveValue(name);
      await button(/Danh sách di tích/).click();
      dialog();
      await pending("Xóa " + name);
      await expect(page.getByText(/Đã ẩn di tích/)).toBeVisible();
      expect((await page.request.get("/api/sites/" + slug)).status()).toBe(404);
      await page.getByLabel("Gồm cả đã xóa").check();
      await button("Xem " + name).click();
      await expect(field("name")).toBeDisabled();
      await pending("Thử xóa lại các tệp");
      await button(/Danh sách di tích/).click();
      await expect(rows).toHaveCount(1);
      await button("Đặt lại").click();
      await button("Sửa Di tích thử nghiệm 1").click();
      const where = { slug: prefix + "-0" };
      const original = await db.site.findUniqueOrThrow({ where });
      await field("name").fill("Không được lưu sau khi hết phiên");
      await guard(db, testName);
      await db.adminSession.updateMany({ where: { admin: { username } }, data: { expiresAt: new Date(0) } });
      const unauthorized = page.waitForResponse(r => r.url().endsWith("/api/admin/sites/" + original.id));
      await button("Lưu thay đổi").click();
      expect((await unauthorized).status()).toBe(401);
      await expect(page).toHaveURL(/\/admin\/login$/);
      expect(await db.site.findUniqueOrThrow({ where })).toEqual(original);
      expect(errors).toEqual([]);
      console.log("202 retry, public hidden, deleted read-only, 401 on save, redirect and unchanged record OK");
    } finally {
      await guard(db, testName);
      const ids = areas.map(a => a.id);
      await db.$transaction([
        db.site.deleteMany({ where: { slug: { startsWith: prefix }, communeId: { in: ids } } }),
        db.commune.deleteMany({ where: { id: { in: ids } } }),
      ]);
    }
  });
});
