import { expect, test } from "./fixtures";
import { copyButton, dragRegion, openFixture, openOverlay } from "./helpers";
test("pasting after Copy image gives the chat app a PNG file and no text", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page, "/settings.html");
  await openOverlay(page);
  await dragRegion(page, { x: 20, y: 10 }, { x: 600, y: 300 });
  await copyButton(page).click();
  await expect(page.locator("emendor-ui .status")).toContainText("Image copied");
  const target = await context.newPage();
  await openFixture(target, "/paste.html");
  await target.locator("#box").click();
  await target.keyboard.press("ControlOrMeta+V");
  await expect(target.locator("#log")).not.toBeEmpty();
  const paste = JSON.parse(await target.locator("#log").innerText());
  expect(paste.types).toEqual(["Files"]);
  expect(paste.files[0]).toMatch(/^image\/png:\d{4,}$/);
  expect(paste.text).toBe("");
});
