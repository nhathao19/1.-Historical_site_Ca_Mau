import { test, expect } from "@playwright/test";

test("desktop and touch select the same commune on land and island", async ({ page }, info) => {
  page.on("pageerror", err => console.error(err.message));
  page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()); });
  const urls = new Set<string>();
  page.on("request", req => urls.add(req.url()));
  await page.goto("/");
  await expect(page.locator("#state")).toContainText("64 xã", { timeout: 20000 });
  await expect(page.locator("a", { hasText: "CC BY" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by/4.0/");
  await expect(page.locator("a", { hasText: "MIT" })).toHaveAttribute("href", "/geo/LICENSE-thanglequoc.txt");
  expect([...urls].some(url => url.endsWith("/geo/ca-mau-2026.10.8-v1.geojson"))).toBe(true);
  expect([...urls].filter(url => /^https?:/.test(url)).every(url => url.startsWith("http://127.0.0.1:43103/"))).toBe(true);
  await page.screenshot({ path: info.outputPath("overview.png") });
  const selected = page.locator("#selected");
  const ids = new Set();
  for (const [name, lng, lat, zoom] of [
    ["ward", 105.7085, 9.289412, 12],
    ["land", 104.805125, 8.6448915, 10], ["island", 104.83268, 8.437207, 13],
  ] as const) {
    await page.evaluate(async center => {
      const map = (window as Window & { checkMap?: import("maplibre-gl").Map }).checkMap!;
      map.jumpTo({ center: [center.lng, center.lat], zoom: center.zoom });
      await map.once("idle");
      document.querySelector("#selected")!.removeAttribute("data-uuid");
    }, { lng, lat, zoom });
    const canvas = page.locator("canvas");
    if (info.project.use.hasTouch) await canvas.tap();
    else await canvas.click();
    await expect(selected).toContainText(name === "ward" ? "Phường Bạc Liêu · 31825" : "Xã Đất Mũi · 32248");
    await expect(selected).toHaveAttribute("data-uuid", /^[a-f0-9-]{36}$/);
    if (name !== "ward") ids.add(await selected.getAttribute("data-uuid"));
    await expect.poll(() => page.evaluate(() => {
      const map = (window as Window & { checkMap?: import("maplibre-gl").Map }).checkMap!;
      return map.loaded() && map.queryRenderedFeatures({ layers: ["selected"] }).length > 0;
    })).toBe(true);
    await page.screenshot({ path: info.outputPath(name + ".png") });
  }
  expect(ids.size).toBe(1);
});

for (const issue of ["missing", "version"]) {
  test("blocks " + issue, async ({ page }) => {
    if (issue === "missing") await page.route("**/*.geojson", route => route.abort());
    else await page.route("**/catalog", async route => {
      const rows = await (await route.fetch()).json();
      rows[0].boundaryVersion = "wrong";
      await route.fulfill({ json: rows });
    });
    await page.goto("/");
    await expect(page.locator("#state")).toContainText("Không thể");
    await expect(page.locator("canvas")).toHaveCount(0);
  });
}
