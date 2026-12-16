import { test as base, chromium, type BrowserContext, type Worker } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const EXTENSION_PATH = fileURLToPath(new URL("../apps/extension/.output/chrome-mv3", import.meta.url));
export const ORIGIN = `http://127.0.0.1:${process.env.E2E_PORT || 4317}`;

type Fixtures = {
  /** Device pixel ratio; 2 stands in for a Retina Mac. */
  scale: number;
  context: BrowserContext;
  serviceWorker: Worker;
  extensionId: string;
};

export const test = base.extend<Fixtures>({
  // Extensions need a persistent context and Playwright's own Chromium build.
  scale: [1, { option: true }],
  context: async ({ scale }, use) => {
    const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "emendor-e2e-")), {
      channel: "chromium",
      headless: !process.env.HEADED,
      viewport: { width: 1200, height: 800 },
      // Emulated scale does not reach chrome.tabs.captureVisibleTab, so force
      // the real one; screenshots then come back at that many pixels per CSS px.
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        `--force-device-scale-factor=${scale}`,
      ],
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: ORIGIN });
    await use(context);
    await context.close();
  },
  serviceWorker: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent("serviceworker");
    await use(worker);
  },
  extensionId: async ({ serviceWorker }, use) => {
    await use(new URL(serviceWorker.url()).host);
  },
});

export const expect = test.expect;
