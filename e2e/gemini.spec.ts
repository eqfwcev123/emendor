import { expect, test } from "./fixtures";
import { dragRegion, editor, openFixture, openOverlay, readClipboard } from "./helpers";

const GEMINI = "https://generativelanguage.googleapis.com/**";
const KEY = "test-gemini-key-not-real";

test("the popup saves and removes the Gemini key in extension storage", async ({ context, extensionId, serviceWorker }) => {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  await popup.getByLabel("Gemini API key").fill(KEY);
  await popup.getByRole("button", { name: "Save" }).click();
  await expect(popup.getByText("Key saved")).toBeVisible();
  await expect(popup.getByLabel("Gemini API key")).toHaveCount(0);
  expect(await serviceWorker.evaluate(() => chrome.storage.local.get("emendor.geminiKey"))).toEqual({
    "emendor.geminiKey": KEY,
  });

  // Billing is off: no Upgrade button.
  await expect(popup.getByRole("button", { name: "Upgrade" })).toHaveCount(0);

  await popup.getByRole("button", { name: "Remove" }).click();
  await expect(popup.getByLabel("Gemini API key")).toBeVisible();
  expect(await serviceWorker.evaluate(() => chrome.storage.local.get("emendor.geminiKey"))).toEqual({});
});

test("Read text sends the image to Gemini with the user's key and uses the result", async ({ context, serviceWorker }) => {
  await serviceWorker.evaluate((key) => chrome.storage.local.set({ "emendor.geminiKey": key }), KEY);
  const calls: { model: string; key: string | null; parts: number; hasImage: boolean }[] = [];
  await context.route(GEMINI, async (route) => {
    const request = route.request();
    const body = request.postDataJSON();
    const parts = body.contents[0].parts as { inline_data?: { mime_type: string; data: string } }[];
    calls.push({
      model: new URL(request.url()).pathname,
      key: await request.headerValue("x-goog-api-key"),
      parts: parts.length,
      hasImage: parts.some((part) => part.inline_data?.mime_type === "image/png" && part.inline_data.data.length > 100),
    });
    await route.fulfill({
      json: { candidates: [{ content: { parts: [{ text: "## Read by Gemini\n\n| Hour | Errors |\n| --- | --- |\n| 10:00 | 48 |" }] } }] },
    });
  });

  const page = await context.newPage();
  await openFixture(page);
  await openOverlay(page);
  await dragRegion(page, { x: 30, y: 30 }, { x: 640, y: 420 });
  const shell = editor(page);

  // Redact first: Gemini then rebuilds the text from the redacted pixels.
  await shell.getByRole("button", { name: "Redact" }).click();
  const box = (await shell.locator(".canvas-slot canvas").boundingBox())!;
  await dragRegion(page, { x: box.x + 10, y: box.y + 100 }, { x: box.x + 300, y: box.y + 140 });
  await shell.getByRole("button", { name: "Read text" }).click();
  await expect(shell.locator(".status")).toHaveText("Read with Gemini. Copy and Magic link now use this text.");
  await expect(shell.getByRole("button", { name: "Text read" })).toBeVisible();

  expect(calls).toHaveLength(1);
  expect(calls[0]).toEqual({
    model: "/v1beta/models/gemini-3.5-flash-lite:generateContent",
    key: KEY,
    parts: 2,
    hasImage: true,
  });

  await shell.getByRole("button", { name: /Copy for your LLM/ }).click();
  await expect(shell.locator(".status")).toHaveText("Copied.");
  const clip = await readClipboard(page);
  expect(clip.text).toContain("## Read by Gemini");
  expect(clip.text).not.toContain("SECRET-4242");

  // Changing the image drops the Gemini text, which no longer matches it.
  await page.keyboard.press("Control+Z");
  await expect(shell.getByRole("button", { name: "Read text" })).toBeVisible();
});

test("Gemini errors are shown in plain words", async ({ context, serviceWorker }) => {
  await serviceWorker.evaluate((key) => chrome.storage.local.set({ "emendor.geminiKey": key }), KEY);
  await context.route(GEMINI, (route) =>
    route.fulfill({ status: 400, json: { error: { message: "API key not valid. Please pass a valid API key.", status: "INVALID_ARGUMENT" } } }),
  );
  const page = await context.newPage();
  await openFixture(page);
  await openOverlay(page);
  await dragRegion(page, { x: 30, y: 30 }, { x: 640, y: 420 });
  const shell = editor(page);
  await shell.getByRole("button", { name: "Read text" }).click();
  await expect(shell.locator(".status.error")).toHaveText("Gemini rejected the API key. Check it in the Emendor popup.");
  await expect(shell.getByRole("button", { name: "Read text" })).toBeEnabled();
});
