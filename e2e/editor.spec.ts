import { expect, test } from "./fixtures";
import { canvasInfo, canvasPixel, dragRegion, editor, openFixture, openOverlay, readClipboard } from "./helpers";

test.beforeEach(async ({ context }) => {
  const page = context.pages()[0] ?? (await context.newPage());
  await openFixture(page);
  await openOverlay(page);
  await dragRegion(page, { x: 30, y: 30 }, { x: 640, y: 420 });
  await expect(editor(page).getByRole("button", { name: /Copy for your LLM/ })).toBeVisible();
});

test("copy puts the image and the Markdown on the clipboard together", async ({ context }) => {
  const page = context.pages()[0]!;
  await page.keyboard.press("Control+C");
  await expect(editor(page).locator(".status")).toHaveText("Copied.");
  const clip = await readClipboard(page);
  expect(clip.types).toEqual(expect.arrayContaining(["text/plain", "image/png"]));
  expect(clip.imageBytes).toBeGreaterThan(1000);
  expect(clip.text).toContain("# Checkout error rate");
  // The token value is hidden automatically; the rest of the text stays.
  expect(clip.text).not.toContain("SECRET-4242");
  expect(clip.text).toContain("Account token: [secret hidden]");
  expect(clip.text).toContain("1 image slice is on the clipboard");
});

test("the capture holds the page, not the overlay", async ({ context }) => {
  const page = context.pages()[0]!;
  const size = await canvasInfo(page);
  // 610 × 390 CSS px at the device scale factor of 1.
  expect(size).toEqual({ width: 610, height: 390 });
  // Top-left corner is the white page background, not the dark overlay shade.
  const [r, g, b] = await canvasPixel(page, 0.01, 0.01);
  expect(Math.min(r!, g!, b!)).toBeGreaterThan(230);
});

test("redact blacks out pixels and drops the page text that was under them", async ({ context }) => {
  const page = context.pages()[0]!;
  const shell = editor(page);
  await shell.getByRole("button", { name: "Redact" }).click();
  const box = (await shell.locator(".canvas-slot canvas").boundingBox())!;
  await dragRegion(page, { x: box.x + 20, y: box.y + 20 }, { x: box.x + box.width * 0.6, y: box.y + box.height * 0.6 });
  await expect(shell.locator(".status")).toContainText("page text is left out");
  const [r, g, b] = await canvasPixel(page, 0.3, 0.3);
  expect(Math.max(r!, g!, b!)).toBeLessThan(40);

  await shell.getByRole("button", { name: /Copy for your LLM/ }).click();
  await expect(shell.locator(".status")).toHaveText("Copied.");
  const clip = await readClipboard(page);
  expect(clip.text).not.toContain("SECRET-4242");
  expect(clip.text).not.toContain("Checkout error rate");
  expect(clip.types).toContain("image/png");
});

test("crop trims the image; undo and redo step through history", async ({ context }) => {
  const page = context.pages()[0]!;
  const shell = editor(page);
  await shell.getByRole("button", { name: "Crop" }).click();
  const frame = (await shell.locator(".crop-layer").boundingBox())!;
  // Drag inside the frame to keep one area.
  await dragRegion(page, { x: frame.x + 10, y: frame.y + 10 }, { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 });
  await page.keyboard.press("Enter");
  const cropped = await canvasInfo(page);
  expect(cropped.width).toBeLessThan(610);
  expect(cropped.height).toBeLessThan(390);

  await page.keyboard.press("Control+Z");
  expect(await canvasInfo(page)).toEqual({ width: 610, height: 390 });
  await page.keyboard.press("Control+Shift+Z");
  expect(await canvasInfo(page)).toEqual(cropped);
  // Cropping keeps the automatic redaction in force.
  await expect(shell.locator(".status")).toHaveText("Hid 1 item: 1 secret · Undo shows them");
});

test("Escape closes the editor and removes the overlay", async ({ context }) => {
  const page = context.pages()[0]!;
  await page.keyboard.press("Escape");
  await expect(page.locator("emendor-ui")).toHaveCount(0);
  // The page is usable and the overlay opens again.
  await openOverlay(page);
});

test("Read text without a Gemini key explains where to add one", async ({ context }) => {
  const page = context.pages()[0]!;
  const shell = editor(page);
  await shell.getByRole("button", { name: "Read text" }).click();
  await expect(shell.locator(".status.error")).toContainText("Add your Gemini API key in the Emendor toolbar popup");
});
