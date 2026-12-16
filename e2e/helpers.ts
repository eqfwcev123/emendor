import type { Page } from "@playwright/test";
import { expect, ORIGIN } from "./fixtures";

export async function openFixture(page: Page, path = "/") {
  await page.goto(`${ORIGIN}${path}`);
  await page.bringToFront();
  // The content script marks the page once it has started.
  await expect
    .poll(() => page.evaluate(() => document.querySelector("emendor-ui") !== null || document.readyState === "complete"))
    .toBe(true);
}

export async function openOverlay(page: Page) {
  // Retry: the content script may still be booting on the first press.
  await expect(async () => {
    await page.keyboard.press("Control+Shift+X");
    await expect(page.getByRole("group", { name: "Selection mode" })).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 10_000 });
}

export async function dragRegion(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

export function editor(page: Page) {
  return page.locator("emendor-ui .editor");
}

export async function canvasInfo(page: Page) {
  return page.locator("emendor-ui .canvas-slot canvas").evaluate((node) => {
    const canvas = node as HTMLCanvasElement;
    return { width: canvas.width, height: canvas.height };
  });
}

/** RGB of the editor canvas pixel at a fraction of its width and height. */
export async function canvasPixel(page: Page, fx: number, fy: number) {
  return page.locator("emendor-ui .canvas-slot canvas").evaluate(
    (node, [x, y]) => {
      const canvas = node as HTMLCanvasElement;
      const data = canvas.getContext("2d")!.getImageData(Math.floor(canvas.width * x), Math.floor(canvas.height * y), 1, 1).data;
      return [data[0], data[1], data[2]];
    },
    [fx, fy],
  );
}

export async function readClipboard(page: Page) {
  return page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const out: { types: string[]; text: string; imageBytes: number } = { types: [], text: "", imageBytes: 0 };
    for (const item of items) {
      out.types.push(...item.types);
      if (item.types.includes("text/plain")) out.text = await (await item.getType("text/plain")).text();
      if (item.types.includes("image/png")) out.imageBytes = (await item.getType("image/png")).size;
    }
    return out;
  });
}

/** The editor's main copy button, whose label changes as it steps through image then text. */
export function copyButton(page: Page) {
  return editor(page).locator("button.copy");
}

/** Presses copy until the text is on the clipboard; returns each write in order. */
export async function copyAll(page: Page) {
  const writes: Awaited<ReturnType<typeof readClipboard>>[] = [];
  for (let press = 0; press < 12; press += 1) {
    await page.evaluate(() => navigator.clipboard.writeText(""));
    const label = (await copyButton(page).innerText()).trim();
    await copyButton(page).click();
    await expect.poll(async () => {
      const clip = await readClipboard(page);
      return clip.imageBytes > 0 || clip.text !== "";
    }).toBe(true);
    writes.push(await readClipboard(page));
    if (label.startsWith("Copy text")) break;
  }
  const images = writes.filter((write) => write.imageBytes > 0);
  const text = writes[writes.length - 1]!.text;
  return { writes, images, text };
}
