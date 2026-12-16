import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { canvasPixel, copyAll, dragRegion, editor, openFixture, openOverlay } from "./helpers";

const REGION = { from: { x: 20, y: 10 }, to: { x: 780, y: 560 } };

/** Centre of a page element as a fraction of the captured region. */
async function spot(page: Page, selector: string) {
  const box = (await page.locator(selector).boundingBox())!;
  const width = REGION.to.x - REGION.from.x;
  const height = REGION.to.y - REGION.from.y;
  return [(box.x + box.width / 2 - REGION.from.x) / width, (box.y + box.height / 2 - REGION.from.y) / height] as const;
}

async function isBlack(page: Page, at: readonly [number, number]) {
  const pixel = await canvasPixel(page, at[0], at[1]);
  return Math.max(...pixel) < 40;
}

async function copyText(page: Page) {
  return (await copyAll(page)).text;
}

test("sensitive values are blacked out and replaced in the text; ordinary values stay", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  const spots = {
    email: await spot(page, "#email"),
    phone: await spot(page, "#phone"),
    card: await spot(page, "#card"),
    key: await spot(page, "#key"),
    heading: await spot(page, "#profile h2"),
  };
  await openOverlay(page);
  await dragRegion(page, REGION.from, REGION.to);
  const shell = editor(page);
  const panel = shell.locator(".redaction");
  await expect(panel.locator(".side-title")).toHaveText("4 items hidden");
  await expect(panel.locator(".tags span")).toHaveText(["1 email", "1 phone number", "1 card number", "1 key"]);
  // The panel shows the exact text that will be pasted, already redacted.
  await expect(shell.locator(".payload")).toContainText("Email [email hidden]");

  for (const name of ["email", "phone", "card", "key"] as const) {
    expect(await isBlack(page, spots[name]), `${name} is blacked out`).toBe(true);
  }
  expect(await isBlack(page, spots.heading), "the heading is untouched").toBe(false);

  const text = await copyText(page);
  expect(text).toContain("Email [email hidden]");
  expect(text).toContain("Phone [phone hidden]");
  expect(text).toContain("Card [card number hidden]");
  for (const secret of ["jane.doe@acme-corp.example", "010-1234-5678", "4111 1111 1111 1111", "sk_live_"]) {
    expect(text).not.toContain(secret);
  }
  for (const ordinary of ["2026-12-16", "Order #4521-8833", "INV-2026-0042", "₩129,000"]) {
    expect(text).toContain(ordinary);
  }
});

test("Undo brings hidden items back, with a warning, and Redo hides them again", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  const email = await spot(page, "#email");
  await openOverlay(page);
  await dragRegion(page, REGION.from, REGION.to);
  const shell = editor(page);
  await expect(shell.locator(".redaction")).toContainText("4 items hidden");

  await page.keyboard.press("Control+Z");
  await expect(shell.locator(".status.error")).toHaveText(
    "Automatic redaction is undone: hidden items are visible again.",
  );
  expect(await isBlack(page, email)).toBe(false);
  expect(await copyText(page)).toContain("jane.doe@acme-corp.example");

  await page.keyboard.press("Control+Shift+Z");
  expect(await isBlack(page, email)).toBe(true);
  expect(await copyText(page)).not.toContain("jane.doe@acme-corp.example");

  // The panel's buttons do the same without the keyboard.
  await shell.getByRole("button", { name: "Show them" }).click();
  await expect(shell.locator(".redaction.exposed")).toContainText("Hidden items are visible");
  expect(await isBlack(page, email)).toBe(false);
  await expect(shell.locator(".payload")).toContainText("jane.doe@acme-corp.example");
  await shell.getByRole("button", { name: "Hide them" }).click();
  await expect(shell.locator(".redaction")).toContainText("4 items hidden");
  expect(await isBlack(page, email)).toBe(true);
  await expect(shell.locator(".payload")).not.toContainText("jane.doe@acme-corp.example");
});

test("turning automatic redaction off in the popup keeps captures as they are", async ({ context, extensionId }) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  const toggle = popup.getByRole("switch", { name: "Hide personal data" });
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await popup.close();

  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  const email = await spot(page, "#email");
  await openOverlay(page);
  await dragRegion(page, REGION.from, REGION.to);
  const shell = editor(page);
  await expect(shell.locator("button.copy")).toBeVisible();
  await expect(shell.locator(".redaction")).toHaveCount(0);
  expect(await isBlack(page, email)).toBe(false);
  expect(await copyText(page)).toContain("jane.doe@acme-corp.example");
});

test("a capture with nothing sensitive is left alone", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/long.html");
  await openOverlay(page);
  await dragRegion(page, { x: 20, y: 60 }, { x: 600, y: 400 });
  await expect(editor(page).locator("button.copy")).toBeVisible();
  await expect(editor(page).locator(".redaction")).toHaveCount(0);
});
