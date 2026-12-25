import { defineConfig } from "@playwright/test";
import { targetUrl, testName } from "./scripts/auth-target";

const baseURL = "http://127.0.0.1:43108";
export default defineConfig({
  testDir: "tests/admin-sites", testMatch: ["session.spec.ts", "historical-profiles.spec.ts"], workers: 1, timeout: 60000,
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 43108",
    url: baseURL, reuseExistingServer: false,
    env: {
      R2_ACCOUNT_ID: "", R2_BUCKET: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "",
      DATABASE_URL: targetUrl(testName), APP_ORIGIN: baseURL,
      MEDIA_DELIVERY_ORIGIN: "https://127.0.0.1:4444", NEXT_TELEMETRY_DISABLED: "1",
    },
  },
  use: { baseURL, trace: "off", screenshot: "off", video: "off" },
});
