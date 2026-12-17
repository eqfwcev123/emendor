import { expect, test } from "./fixtures";
import { canvasInfo, canvasPixel, editor, openFixture, openOverlay, readClipboard } from "./helpers";

const BEIGE = [0xf4, 0xef, 0xe4];
const BLUE = [0xe4, 0xec, 0xf4];

function near(actual: number[], expected: number[]) {
  return actual.every((value, index) => Math.abs(value - expected[index]!) <= 6);
}

test("scroll capture stitches the whole page in order without repeating the fixed header", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/long.html");
  const docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(docHeight).toBe(2000);
  // Where the email sits on the page, in document pixels (scale 1).
  const mail = await page.locator("#mail").evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + window.scrollY + rect.height / 2 };
  });

  await openOverlay(page);
  await page.keyboard.press("s");
  const toolbar = page.locator("emendor-ui .toolbar.recording");
  await expect(toolbar).toContainText("Screen 1 of 15");

  // Add screens until the page ends, then stitch.
  for (let screen = 2; screen <= 3; screen += 1) {
    await toolbar.getByRole("button", { name: /Add next screen/ }).click();
    await expect(toolbar).toContainText(`Screen ${screen} of 15`);
  }
  await expect(toolbar).toContainText("End of the page.");
  await expect(toolbar.getByRole("button", { name: /Add next screen/ })).toBeDisabled();
  await toolbar.getByRole("button", { name: /Stitch 3 screens/ }).click();

  const shell = editor(page);
  await expect(shell.locator("button.copy")).toBeVisible();
  // The email on the third screen was hidden as that screen was captured.
  await expect(shell.locator(".redaction .side-title")).toHaveText("1 item hidden");
  const size = await canvasInfo(page);
  expect(size.width).toBe(1200);
  expect(size.height).toBe(2000);
  await expect(shell.locator(".shell-head .meta")).toContainText("2 images");

  // Each 500px band sits where it sits on the page.
  for (const [y, color] of [[250, BEIGE], [750, BLUE], [1250, BEIGE], [1750, BLUE]] as const) {
    const pixel = await canvasPixel(page, 0.9, y / size.height);
    expect(near(pixel, [...color]), `band at y=${y} was rgb(${pixel})`).toBe(true);
  }
  // The fixed dark header was hidden while capturing, so no frame carries it.
  for (const y of [5, 805, 1205]) {
    const pixel = await canvasPixel(page, 0.9, y / size.height);
    expect(Math.min(...pixel), `header at y=${y}`).toBeGreaterThan(150);
  }

  // Billing is off, so there is no watermark: the bottom-right corner is page colour.
  const corner = await canvasPixel(page, 0.97, 0.99);
  expect(near(corner, BLUE) || Math.min(...corner) > 100).toBe(true);

  // Text from every screen is kept, once each.
  await shell.locator("button.copy").click();
  const payload = shell.locator(".payload");
  for (const part of ["Part 1", "Part 2", "Part 3", "Part 4"]) await expect(payload).toContainText(part);
  await expect(payload).toContainText("Contact [email hidden] for access.");
  await expect(payload).not.toContainText("ops@acme.example");
  const mailPixel = await canvasPixel(page, mail.x / size.width, mail.y / size.height);
  expect(Math.max(...mailPixel), "email is blacked out in the stitched image").toBeLessThan(40);
  await expect(payload).toContainText("This text goes with 2 image slices, in order.");

  // A tall capture is cut into 1600px slices; each can be copied on its own.
  const strip = shell.locator(".slice-strip");
  await expect(strip.getByRole("button", { name: /Copy slice/ })).toHaveCount(2);
  await strip.getByRole("button", { name: "Copy slice 2" }).click();
  await expect(shell.locator(".status")).toHaveText("Slice 2 is on the clipboard.");
  const clip = await readClipboard(page);
  expect(clip.types).toEqual(["image/png"]);
  expect(clip.imageBytes).toBeGreaterThan(500);

  await page.keyboard.press("Escape");

  // The page scroll position is restored and the header is visible again.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator("body > header")).toBeVisible();
});

test("cancelling a scroll capture restores the page", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/long.html");
  await openOverlay(page);
  await page.keyboard.press("s");
  const toolbar = page.locator("emendor-ui .toolbar.recording");
  await toolbar.getByRole("button", { name: /Add next screen/ }).click();
  await expect(toolbar).toContainText("Screen 2 of 15");
  await toolbar.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Drag to frame a region")).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.locator("body > header").evaluate((el) => getComputedStyle(el).visibility)).toBe("visible");
});

test("scroll capture hides a header that turns fixed on scroll and fixed parts that force themselves visible", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/long-reveal.html");
  await openOverlay(page);
  await page.keyboard.press("s");
  const toolbar = page.locator("emendor-ui .toolbar.recording");
  await expect(toolbar).toContainText("Screen 1 of 15");
  for (let screen = 2; screen <= 3; screen += 1) {
    await toolbar.getByRole("button", { name: /Add next screen/ }).click();
    await expect(toolbar).toContainText(`Screen ${screen} of 15`);
  }
  await toolbar.getByRole("button", { name: /Stitch 3 screens/ }).click();
  await expect(editor(page).locator("button.copy")).toBeVisible();
  const size = await canvasInfo(page);

  // The nav was fixed by the time screens 2 and 3 were taken; neither may carry it.
  for (const y of [805, 1205]) {
    const pixel = await canvasPixel(page, 0.5, y / size.height);
    expect(Math.min(...pixel), `nav at y=${y}`).toBeGreaterThan(150);
  }
  // The chat button sits at the bottom of every screen; its visible child must be hidden too.
  for (const y of [760, 1160, 1980]) {
    const pixel = await canvasPixel(page, 0.97, y / size.height);
    expect(Math.min(...pixel), `chat button at y=${y}`).toBeGreaterThan(150);
  }

  await page.keyboard.press("Escape");
  await expect(page.locator("#chat span")).toBeVisible();
});
