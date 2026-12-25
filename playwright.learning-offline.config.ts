import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:43119";

export default defineConfig({
  testDir: "tests/learning-offline",
  outputDir: "test-results/learning-offline",
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL,
    browserName: "chromium",
    channel: process.env.OFFLINE_BROWSER || "msedge",
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
    trace: "off",
    video: "off",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 720 } } },
    {
      name: "mobile",
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
  ],
});
