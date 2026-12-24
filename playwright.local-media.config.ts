import { defineConfig } from "@playwright/test";

import { targetUrl, testName } from "./scripts/auth-target";

const baseURL = "http://127.0.0.1:43111";
export default defineConfig({
  testDir: "tests/local-media", workers: 1, timeout: 60000,
  webServer: [{
    command: "node node_modules/wrangler/bin/wrangler.js dev --config local-r2/wrangler.json --local --ip 127.0.0.1 --port 8787 --inspector-port 0 --persist-to .wrangler/state --log-level none --show-interactive-dev-session=false",
    url: "http://127.0.0.1:8787", reuseExistingServer: false,
    env: { DATABASE_URL: "", DOTENV_CONFIG_PATH: "", WRANGLER_SEND_METRICS: "false", WRANGLER_LOG: "none", CI: "true" },
    stdout: "ignore", stderr: "ignore",
  }, {
    command: "npm run dev -- --hostname 127.0.0.1 --port 43111",
    url: baseURL, reuseExistingServer: false, stdout: "ignore", stderr: "ignore",
    env: {
      DATABASE_URL: targetUrl(testName), APP_ORIGIN: baseURL, NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_LOCAL_R2: "1", MEDIA_DELIVERY_ORIGIN: "", R2_ACCOUNT_ID: "", R2_BUCKET: "",
      R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", MEDIA_IMAGE_MAX_BYTES: "10485760", MEDIA_VIDEO_MAX_BYTES: "52428800",
    },
  }],
  use: { baseURL, channel: "msedge", trace: "off", video: "off", screenshot: "off" },
});
