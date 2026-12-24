import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:43103";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  webServer: { command: "npm run map:check", url: baseURL, reuseExistingServer: false },
  use: {
    baseURL, browserName: "chromium", channel: process.env.A03_BROWSER || "msedge",
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});
