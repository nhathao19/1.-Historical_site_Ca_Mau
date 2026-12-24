import { defineConfig } from "@playwright/test";
import { testName, targetUrl } from "./scripts/auth-target";

const closed = process.env.A04_CLOSED_CHECK === "1";
const baseURL = "http://127.0.0.1:43104";
export default defineConfig({
  testDir: "tests/auth-e2e",
  workers: 1,
  webServer: {
    command: "npm run " + (closed ? "start" : "dev") + " -- --hostname 127.0.0.1 --port 43104",
    url: baseURL, reuseExistingServer: false,
    env: { APP_ORIGIN: baseURL, DATABASE_URL: targetUrl(testName), NEXT_TELEMETRY_DISABLED: "1" },
  },
  use: {
    baseURL, browserName: "chromium", channel: process.env.A04_BROWSER || "msedge",
    trace: "off", screenshot: "off", video: "off",
  },
  projects: closed ? [{ name: "closed", testMatch: /closed\.spec\.ts/ }] : [
    { name: "anonymous", testMatch: /anonymous\.spec\.ts/ },
    { name: "session", testMatch: /session\.spec\.ts/ },
  ],
});
