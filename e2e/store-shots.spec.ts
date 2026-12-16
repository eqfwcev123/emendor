// Regenerates the Chrome Web Store screenshots (1280 × 800) in docs/store/screenshots.
// Skipped in the normal test run:  STORE_SHOTS=1 npx playwright test e2e/store-shots.spec.ts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "./fixtures";
import { dragRegion, editor, openOverlay } from "./helpers";

const DIR = fileURLToPath(new URL("../docs/store/screenshots", import.meta.url));
const SIZE = { width: 1280, height: 800 };
// A made-up address, so the editor's source line reads like a real app.
const DEMO_URL = "https://app.northwind.example/checkout";
const DEMO = readFileSync(fileURLToPath(new URL("./pages/store-demo.html", import.meta.url)));

test.skip(!process.env.STORE_SHOTS, "set STORE_SHOTS=1 to regenerate store screenshots");

test("store screenshots", async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.setViewportSize(SIZE);
  await context.route(DEMO_URL, (route) => route.fulfill({ body: DEMO, contentType: "text/html" }));
  await page.goto(DEMO_URL);

  // 1. Element mode: hover picks the chart card.
  await openOverlay(page);
  await page.keyboard.press("e");
  const chart = (await page.locator("#chart").boundingBox())!;
  // The card's own padding, so the whole card is picked rather than a line in it.
  await page.mouse.move(chart.x + chart.width - 10, chart.y + chart.height - 8);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/2-element.png` });

  // 2. Circle mode, mid-stroke around the chart's spike.
  await page.keyboard.press("c");
  const t = { x: chart.x + chart.width * 0.45, y: chart.y + 60, width: chart.width * 0.5, height: chart.height - 120 };
  const cx = t.x + t.width / 2, cy = t.y + t.height / 2, rx = t.width / 2 + 10, ry = t.height / 2 + 16;
  await page.mouse.move(cx + rx, cy);
  await page.mouse.down();
  for (let a = 0; a <= Math.PI * 1.85; a += 0.08) {
    await page.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a) * 0.98);
  }
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${DIR}/3-circle.png` });
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 3. The editor after a box capture: secrets hidden, text ready to paste.
  await openOverlay(page);
  await page.keyboard.press("b");
  const owner = (await page.locator("#owner").boundingBox())!;
  const kpis = (await page.locator(".kpis").boundingBox())!;
  await dragRegion(page, { x: chart.x - 8, y: kpis.y - 8 }, { x: owner.x + owner.width + 8, y: owner.y + owner.height + 8 });
  await editor(page).locator("button.copy").waitFor();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DIR}/1-editor.png` });
  await page.keyboard.press("Escape");

  // 4. The popup, set on a plain backdrop with a caption.
  const popup = await context.newPage();
  await popup.setViewportSize({ width: 380, height: 560 });
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.waitForTimeout(400);
  const shot = (await popup.screenshot({ fullPage: true })).toString("base64");
  const stage = await context.newPage();
  await stage.setViewportSize(SIZE);
  await stage.setContent(`<!doctype html><body style="margin:0;height:800px;display:flex;align-items:center;justify-content:center;gap:72px;background:#0a0a0c;font-family:Inter,-apple-system,sans-serif;color:#ededef">
    <div style="max-width:440px"><h1 style="font-size:40px;line-height:1.15;margin:0 0 16px;font-weight:650">Private by default.</h1>
    <p style="font-size:19px;line-height:1.55;color:#a6a6af;margin:0">Captures stay in your browser. Emails, phone numbers, card numbers and API keys are blacked out before you copy. No account needed.</p></div>
    <img src="data:image/png;base64,${shot}" style="width:380px;border-radius:16px;border:1px solid #2b2b31">
  </body>`);
  await stage.screenshot({ path: `${DIR}/4-popup.png` });

  // Small promo tile, 440 × 280.
  const tile = await context.newPage();
  await tile.setViewportSize({ width: 440, height: 280 });
  await tile.setContent(`<!doctype html><body style="margin:0;height:280px;display:flex;flex-direction:column;justify-content:center;padding:0 40px;background:#111114;font-family:-apple-system,'Segoe UI',sans-serif;color:#ededef">
    <div style="display:flex;align-items:center;gap:14px">
      <svg width="52" height="52" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" fill="#F2A54A"/><path d="M8 8h8M8 12h5M8 16h8" stroke="#111114" stroke-width="2" stroke-linecap="round"/></svg>
      <span style="font-size:36px;font-weight:650;letter-spacing:-.01em">Emendor</span>
    </div>
    <p style="margin:18px 0 0;font-size:21px;line-height:1.35;color:#a6a6af">Show your AI chat exactly what's on screen, <span style="color:#f2a54a">secrets hidden.</span></p>
  </body>`);
  await tile.screenshot({ path: fileURLToPath(new URL("../docs/store/promo-small-440x280.png", import.meta.url)) });
});
