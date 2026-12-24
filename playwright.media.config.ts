import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { targetUrl, testName } from "./scripts/auth-target";

const dummy = (bytes: number) => process.env.A054_OFFLINE_SIGN === "1" ? randomBytes(bytes).toString("hex") : "";
const baseURL = "http://127.0.0.1:43109";
export default defineConfig({
  testDir: "tests/media", testMatch: "session.spec.ts", workers: 1, timeout: 60000,
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 43109",
    url: baseURL, reuseExistingServer: false,
    env: {
      R2_ACCOUNT_ID: dummy(16), R2_BUCKET: "offline-test",
      R2_ACCESS_KEY_ID: dummy(16), R2_SECRET_ACCESS_KEY: dummy(32),
      MEDIA_IMAGE_MAX_BYTES: "10485760", MEDIA_VIDEO_MAX_BYTES: "52428800",
      DATABASE_URL: targetUrl(testName), APP_ORIGIN: baseURL,
      MEDIA_DELIVERY_ORIGIN: "https://127.0.0.1:4444", NEXT_TELEMETRY_DISABLED: "1",
    },
  },
  use: { baseURL, trace: "off", screenshot: "off", video: "off" },
});
