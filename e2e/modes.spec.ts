import { expect, test } from "./fixtures";
import { canvasInfo, editor, openFixture, openOverlay, readClipboard } from "./helpers";

test("Circle mode captures the box around the drawn loop", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  await openOverlay(page);
  await page.keyboard.press("c");
  const toolbar = page.locator("emendor-ui .toolbar");
  await expect(toolbar.getByRole("button", { name: /Circle/ })).toHaveAttribute("aria-pressed", "true");
  await expect(toolbar).toContainText("Circle what the LLM should see");

  // A rough loop around the Profile card, centred at (300, 120).
  const points = Array.from({ length: 41 }, (_, index) => {
    const angle = (index / 40) * Math.PI * 2;
    return { x: 300 + Math.cos(angle) * 200, y: 120 + Math.sin(angle) * 80 };
  });
  await page.mouse.move(points[0]!.x, points[0]!.y);
  await page.mouse.down();
  for (const point of points.slice(1)) await page.mouse.move(point.x, point.y);
  await expect(page.locator("emendor-ui svg.lasso path")).toHaveCount(1);
  await page.mouse.up();

  await expect(editor(page).getByRole("button", { name: /Copy for your LLM/ })).toBeVisible();
  // Bounding box 400 × 160 plus 10px padding on each side.
  const size = await canvasInfo(page);
  expect(Math.abs(size.width - 420)).toBeLessThanOrEqual(2);
  expect(Math.abs(size.height - 180)).toBeLessThanOrEqual(2);
});

test("Element mode highlights, widens with ↑, narrows with ↓, and captures only that element", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  await openOverlay(page);
  await page.keyboard.press("e");
  const chip = page.locator("emendor-ui .size-chip");

  const cell = (await page.locator("#invoices td").first().boundingBox())!;
  await page.mouse.move(cell.x + 5, cell.y + 5);
  await expect(chip).toContainText("td");
  await page.keyboard.press("ArrowUp");
  await expect(chip).toContainText("tr");
  await page.keyboard.press("ArrowUp");
  await expect(chip).toContainText("tbody");
  await page.keyboard.press("ArrowUp");
  await expect(chip).toContainText("table#invoices");
  await page.keyboard.press("ArrowDown");
  await expect(chip).toContainText("tbody");
  await page.keyboard.press("ArrowUp");
  await expect(chip).toContainText("table#invoices");

  await page.keyboard.press("Enter");
  const shell = editor(page);
  await expect(shell.getByRole("button", { name: /Copy for your LLM/ })).toBeVisible();
  const table = (await page.locator("#invoices").boundingBox())!;
  const size = await canvasInfo(page);
  expect(Math.abs(size.width - Math.round(table.width))).toBeLessThanOrEqual(2);
  expect(Math.abs(size.height - Math.round(table.height))).toBeLessThanOrEqual(2);

  await shell.getByRole("button", { name: /Copy for your LLM/ }).click();
  await expect(shell.locator(".status")).toHaveText("Copied.");
  const text = (await readClipboard(page)).text;
  expect(text).toContain("| INV-2026-0042 | ₩129,000 |");
  // Only the table: nothing from the cards around it.
  expect(text).not.toContain("Billing");
  expect(text).not.toContain("[card number hidden]");
});

test("Element mode clicks capture plain div text, and the mode is remembered", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  await openOverlay(page);
  await page.locator("emendor-ui .toolbar").getByRole("button", { name: /Element/ }).click();

  const plain = (await page.locator("#plain-card").boundingBox())!;
  await page.mouse.move(plain.x + 3, plain.y + 3);
  await expect(page.locator("emendor-ui .size-chip")).toContainText("div#plain-card");
  await page.mouse.down();
  await page.mouse.up();

  const shell = editor(page);
  await shell.getByRole("button", { name: /Copy for your LLM/ }).click();
  await expect(shell.locator(".status")).toHaveText("Copied.");
  expect((await readClipboard(page)).text).toContain("Plain div text that has no block tags at all");

  await page.keyboard.press("Escape");
  await expect(page.locator("emendor-ui .shell")).toHaveCount(0);
  await openOverlay(page);
  await expect(page.locator("emendor-ui .toolbar")).toContainText("Click an element");
  await expect(page.locator("emendor-ui .toolbar").getByRole("button", { name: /Element/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
