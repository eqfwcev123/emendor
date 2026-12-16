import { expect, test } from "./fixtures";
import { canvasInfo, canvasPixel, dragRegion, editor, openFixture, openOverlay } from "./helpers";

test.use({ scale: 2 });

test("on a 2x screen a region keeps full resolution and frames the same area", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page);
  await openOverlay(page);
  await dragRegion(page, { x: 30, y: 30 }, { x: 640, y: 420 });
  await expect(editor(page).getByRole("button", { name: /Copy for your LLM/ })).toBeVisible();
  // 610 × 390 CSS px at 2x, still under the 1600px width cap.
  expect(await canvasInfo(page)).toEqual({ width: 1220, height: 780 });
  // The report box border sits at CSS (40, 40) on the page, so 10px into the crop.
  const insideReport = await canvasPixel(page, 30 / 610, 30 / 390);
  expect(Math.min(...insideReport)).toBeGreaterThan(230);
});

test("on a 2x screen a scroll capture is scaled to the 1600px cap with bands in place", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/long.html");
  await openOverlay(page);
  await page.keyboard.press("s");
  const toolbar = page.locator("emendor-ui .toolbar.recording");
  await toolbar.getByRole("button", { name: /Add next screen/ }).click();
  await toolbar.getByRole("button", { name: /Add next screen/ }).click();
  await expect(toolbar).toContainText("End of the page.");
  await toolbar.getByRole("button", { name: /Stitch 3 screens/ }).click();
  await expect(editor(page).getByRole("button", { name: /Copy for your LLM/ })).toBeVisible();

  const size = await canvasInfo(page);
  expect(size.width).toBe(1600);
  expect(Math.abs(size.height - Math.round((2000 * 1600) / 1200))).toBeLessThanOrEqual(2);
  const beige = [0xf4, 0xef, 0xe4];
  const blue = [0xe4, 0xec, 0xf4];
  for (const [y, color] of [[250, beige], [750, blue], [1250, beige], [1750, blue]] as const) {
    const pixel = await canvasPixel(page, 0.9, y / 2000);
    expect(pixel.every((value, index) => Math.abs(value - color[index]!) <= 6), `band at ${y}: ${pixel}`).toBe(true);
  }
});
