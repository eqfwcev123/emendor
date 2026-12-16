import { expect, test } from "./fixtures";
import { copyAll, dragRegion, editor, openFixture, openOverlay } from "./helpers";

test("region capture opens the editor with the framed image and page text", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page);
  await openOverlay(page);
  await dragRegion(page, { x: 30, y: 30 }, { x: 640, y: 420 });

  const shell = editor(page);
  await expect(shell.locator("button.copy")).toBeVisible();
  await expect(shell.locator(".shell-head .meta")).toContainText("1 image");

  await shell.locator("button.copy").click();
  await expect(shell.locator(".status")).toContainText("Image copied");
  const payload = shell.locator(".payload");
  await expect(payload).toContainText("# Checkout error rate");
  await expect(payload).toContainText("| 10:00 | 48 |");
  await expect(payload).toContainText(`Source: http://127.0.0.1`);
});

test("text in plain divs and spans is kept, in page order, without chart labels", async ({ context }) => {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  await openFixture(page, "/store-demo.html");
  const top = (await page.locator(".kpis").boundingBox())!;
  const errors = (await page.locator("#errors").boundingBox())!;
  await openOverlay(page);
  await dragRegion(page, { x: 10, y: top.y - 6 }, { x: 1270, y: errors.y + errors.height + 6 });

  const text = (await copyAll(page)).text;
  // Number cards built from divs only.
  for (const part of ["Error rate", "2.4%", "+1.9 pts since 10:00", "812 ms", "18,204", "Conversion"]) {
    expect(text).toContain(part);
  }
  expect(text).toContain("Spike starts with the 10:00 deploy (v4.18.2)");
  // A card's label, value and note stay together; cards are separate paragraphs.
  expect(text).toContain("Error rate\n2.4%\n+1.9 pts since 10:00\n\np95 latency\n812 ms");
  // Each card once, in reading order.
  expect(text.split("812 ms").length).toBe(2);
  expect(text.indexOf("Error rate")).toBeLessThan(text.indexOf("Failed checkouts per hour"));
  expect(text.indexOf("Failed checkouts per hour")).toBeLessThan(text.indexOf("| PaymentIntent timeout"));
  // Axis labels drawn inside the chart are left to the image.
  expect(text).not.toContain("06:00");
  // Redaction still applies to the new text.
  expect(text).toContain("[email hidden]");
  expect(text).not.toContain("sk_live_");
});
