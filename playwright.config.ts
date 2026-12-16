import { defineConfig } from "@playwright/test";

// Lets context.route() see requests made by the extension service worker (Gemini).
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = "1";

const port = Number(process.env.E2E_PORT || 4317);

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  // One extension profile per test; captureVisibleTab and the clipboard are
  // per-window, so tests run one at a time.
  workers: 1,
  timeout: 45_000,
  reporter: [["list"]],
  use: { trace: "off" },
  webServer: {
    command: "node e2e/server.mjs",
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: true,
    env: { E2E_PORT: String(port) },
  },
});
