import { defineConfig } from "@playwright/test";

// Dedicated, loopback-only test instance. Never share the running demo's port or state.
export default defineConfig({
  testDir: ".", testMatch: "storage.spec.ts", workers: 1, timeout: 60000,
  webServer: {
    command: "node node_modules/wrangler/bin/wrangler.js dev --config local-r2/wrangler.json --local --ip 127.0.0.1 --port 18789 --inspector-port 0 --persist-to .wrangler/tradition-test --log-level none --show-interactive-dev-session=false",
    cwd: process.cwd(), url: "http://127.0.0.1:18789", reuseExistingServer: false,
    env: { DATABASE_URL: "", DOTENV_CONFIG_PATH: "", WRANGLER_SEND_METRICS: "false", WRANGLER_LOG: "none", CI: "true" },
    stdout: "ignore", stderr: "ignore",
  },
  use: { trace: "off", screenshot: "off", video: "off" },
});
