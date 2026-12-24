import { defineConfig } from "@playwright/test";
import { localUrl } from "./scripts/local-db";

const baseURL = "http://127.0.0.1:43110";
export default defineConfig({
  testDir: "tests/learning", outputDir: "test-results/learning", workers: 1, timeout: 45000,
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port 43110", url: baseURL,
    reuseExistingServer: false, env: { DATABASE_URL: localUrl(), NEXT_TELEMETRY_DISABLED: "1" },
  },
  use: {
    baseURL, browserName: "chromium", channel: process.env.A03_BROWSER || "msedge",
    launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
    trace: "off", video: "off",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 720 } } },
    { name: "wide", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
});
