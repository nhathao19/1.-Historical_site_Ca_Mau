import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { require as loadTs } from "tsx/cjs/api";

const { withFixture }: typeof import("../../auth-fixture") = loadTs("../../auth-fixture.ts", __filename);
const { guard, testName }: typeof import("../../../scripts/auth-target") = loadTs("../../../scripts/auth-target.ts", __filename);

test.use({ channel: "msedge" });

test("admin historicalProfiles: open legacy article, add two groups, reorder, persist, clear with [], reject null", async ({ page, baseURL }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.name));
  const root = "/api/admin/traditions";
  const headers = { Origin: baseURL!, "X-Admin-Request": "1" };
  const slug = "hp-test-" + randomUUID();
  const sectionId = randomUUID();
  const milestoneId = randomUUID();

  const syntheticEdition = {
    slug,
    title: "Chuyên đề thử hồ sơ lịch sử",
    lead: "Bài đọc tổng hợp không chứa dữ liệu thật.",
    sources: ["https://example.org/" + slug],
    article: { sections: [{ id: sectionId, heading: "Giới thiệu", body: "Nội dung mẫu." }], placements: [] },
    milestones: [{ id: milestoneId, title: "Mốc mẫu", dateLabel: "1975", description: null, sortOrder: 0 }],
  };

  await withFixture(async (db, username, password) => {
    if (await db.traditionArticle.count()) throw Error("DB test có chuyên đề");
    const ids: string[] = [];
    try {
      await page.goto("/admin/login");
      await page.locator("#username").fill(username);
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Đăng nhập" }).click();
      await expect(page).toHaveURL(baseURL + "/admin");

      // Create synthetic legacy article with no historicalProfiles.
      const created = await page.request.post(root, { headers, data: { edition: syntheticEdition } });
      expect(created.status()).toBe(201);
      const createdBody = (await created.json()).data;
      ids.push(createdBody.id);
      expect(createdBody.historicalProfiles).toBeNull();

      // Explicit PATCH null must fail with 400.
      const badNull = await page.request.patch(root + "/" + createdBody.id, {
        headers,
        data: { version: createdBody.updatedAt, edition: { ...syntheticEdition, historicalProfiles: null } },
      });
      expect(badNull.status()).toBe(400);

      // Open article in admin UI.
      await page.goto("/admin?tab=traditions");
      await page.locator(".bar").filter({ hasText: syntheticEdition.title }).getByRole("button", { name: "Biên tập" }).click();
      await expect(page.getByText("Lãnh đạo qua các thời kỳ")).toBeVisible();
      await expect(page.getByText("Chưa có hồ sơ trong nhóm này.")).toHaveCount(2);

      const groups = page.locator(".profileGroupEditor");
      const cmdGroup = groups.nth(0);
      const polGroup = groups.nth(1);

      // Add 2 COMMAND profiles: A then C.
      await cmdGroup.getByRole("button", { name: /Thêm Chỉ huy/ }).click();
      await cmdGroup.getByRole("button", { name: /Thêm Chỉ huy/ }).click();
      const cmdCards = cmdGroup.locator(".point");
      await cmdCards.nth(0).getByLabel(/Nhãn chức vụ ngắn/).fill("Chỉ huy mẫu 1");
      await cmdCards.nth(0).getByLabel(/Tên hiển thị/).fill("Nhân vật lịch sử mẫu A");
      await cmdCards.nth(0).getByLabel(/Khoảng thời gian/).fill("1960–1965");
      await cmdCards.nth(0).getByLabel(/Mức độ xác minh/).selectOption("verified");
      await cmdCards.nth(0).getByLabel(/Nguồn HTTPS bắt buộc/).fill("https://example.org/a");

      await cmdCards.nth(1).getByLabel(/Nhãn chức vụ ngắn/).fill("Chỉ huy mẫu 2");
      await cmdCards.nth(1).getByLabel(/Tên hiển thị/).fill("Nhân vật lịch sử mẫu C");
      await cmdCards.nth(1).getByLabel(/Khoảng thời gian/).fill("1966–1970");
      await cmdCards.nth(1).getByLabel(/Mức độ xác minh/).selectOption("verified");
      await cmdCards.nth(1).getByLabel(/Nguồn HTTPS bắt buộc/).fill("https://example.org/c");

      // Reorder COMMAND: move first item (A) down so C is first.
      await cmdCards.nth(0).getByRole("button", { name: "↓ Xuống" }).click();

      // Add 1 POLITICAL profile (provisional): B.
      await polGroup.getByRole("button", { name: /Thêm Công tác chính trị/ }).click();
      const polCard = polGroup.locator(".point").first();
      await polCard.getByLabel(/Nhãn chức vụ ngắn/).fill("Chính trị mẫu");
      await polCard.getByLabel(/Tên hiển thị/).fill("Nhân vật lịch sử mẫu B");
      await polCard.getByLabel(/Khoảng thời gian/).fill("chưa rõ");
      await polCard.getByLabel(/Mức độ xác minh/).selectOption("provisional");
      await polCard.getByLabel(/Nguồn HTTPS bắt buộc/).fill("https://example.org/b");

      // Cancelling logout while draft is dirty must keep editor and unsaved changes intact.
      let logoutMessage = "";
      page.once("dialog", dialog => {
        logoutMessage = dialog.message();
        dialog.dismiss();
      });
      await page.getByRole("button", { name: "Đăng xuất" }).click();
      expect(logoutMessage).toContain("chuyên đề");
      await expect(page).toHaveURL(baseURL + "/admin?tab=traditions");
      await expect(polCard.getByLabel(/Tên hiển thị/)).toHaveValue("Nhân vật lịch sử mẫu B");

      await page.getByRole("button", { name: "Lưu chuyên đề" }).click();
      await expect(page.getByText("Đã lưu chuyên đề.")).toBeVisible();

      // Reload admin and verify persisted order and fields.
      await page.reload();
      await page.locator(".bar").filter({ hasText: syntheticEdition.title }).getByRole("button", { name: "Biên tập" }).click();
      await expect(page.locator(".profileGroupEditor").nth(0).locator(".point").nth(0).getByLabel(/Tên hiển thị/))
        .toHaveValue("Nhân vật lịch sử mẫu C");
      await expect(page.locator(".profileGroupEditor").nth(0).locator(".point").nth(1).getByLabel(/Tên hiển thị/))
        .toHaveValue("Nhân vật lịch sử mẫu A");
      await expect(page.locator(".profileGroupEditor").nth(1).locator(".point").nth(0).getByLabel(/Tên hiển thị/))
        .toHaveValue("Nhân vật lịch sử mẫu B");

      // Check public rendering: order, HTTPS source link, provisional badge.
      await page.goto("/truyen-thong#" + slug);
      const section = page.locator("#" + slug + "-leaders");
      await expect(section.getByRole("heading", { name: "Lãnh đạo qua các thời kỳ" })).toBeVisible();
      const publicCmd = section.locator(".profileGroup").nth(0).locator("h4");
      await expect(publicCmd).toHaveText(["Nhân vật lịch sử mẫu C", "Nhân vật lịch sử mẫu A"]);
      await expect(section.locator(".profileGroup").nth(1).getByText("Tư liệu tạm · cần đối chiếu thêm")).toBeVisible();
      await expect(section.locator(".profileSource").first()).toHaveAttribute("href", "https://example.org/c");

      // Delete all 3 profiles (confirm dialog) and save to intentionally clear ([]).
      await page.goto("/admin?tab=traditions");
      await page.locator(".bar").filter({ hasText: syntheticEdition.title }).getByRole("button", { name: "Biên tập" }).click();
      for (let i = 0; i < 3; i++) {
        page.once("dialog", dialog => dialog.accept());
        await page.getByRole("button", { name: "Xóa hồ sơ" }).first().click();
      }
      await page.getByRole("button", { name: "Lưu chuyên đề" }).click();
      await expect(page.getByText("Đã lưu chuyên đề.")).toBeVisible();

      const saved = await db.traditionArticle.findUniqueOrThrow({ where: { id: createdBody.id } });
      expect(saved.historicalProfiles).toEqual([]);

      await page.goto("/truyen-thong#" + slug);
      await expect(page.locator("#" + slug + "-leaders").getByText("Chưa có hồ sơ lịch sử được cập nhật cho chuyên đề này.")).toBeVisible();
      expect(errors).toEqual([]);
    } finally {
      if (ids.length) {
        await guard(db, testName);
        await db.siteMedia.deleteMany({ where: { traditionId: { in: ids } } });
        await db.traditionArticle.deleteMany({ where: { id: { in: ids } } });
      }
    }
  });
});
