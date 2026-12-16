import { expect, test } from "./fixtures";
import { dragRegion, editor, openFixture, openOverlay } from "./helpers";

test("region capture opens the editor with the framed image and page text", async ({ context }) => {
  const page = await context.newPage();
  await openFixture(page);
  await openOverlay(page);
  await dragRegion(page, { x: 30, y: 30 }, { x: 640, y: 420 });

  const shell = editor(page);
  await expect(shell.getByRole("button", { name: /Copy for your LLM/ })).toBeVisible();
  await expect(shell.locator(".shell-head .meta")).toContainText("1 slice");

  await shell.getByRole("button", { name: /Copy for your LLM/ }).click();
  await expect(shell.locator(".status")).toHaveText(/Copied/);
  await shell.getByRole("button", { name: "Show text" }).click();
  const payload = shell.locator(".payload");
  await expect(payload).toContainText("# Checkout error rate");
  await expect(payload).toContainText("| 10:00 | 48 |");
  await expect(payload).toContainText(`Source: http://127.0.0.1`);
});
