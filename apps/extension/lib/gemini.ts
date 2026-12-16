import { GEMINI_MODEL, OCR_PROMPT } from "@emendor/shared";
import { browser } from "wxt/browser";

// The user's own Gemini API key. It stays in this browser's extension storage
// and is only sent to Google; Emendor's server never sees it.
const KEY = "emendor.geminiKey";

export async function getGeminiKey(): Promise<string | null> {
  const bag = await browser.storage.local.get(KEY);
  const value = bag[KEY];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function setGeminiKey(value: string) {
  const key = value.trim();
  if (!key) {
    await browser.storage.local.remove(KEY);
    return;
  }
  await browser.storage.local.set({ [KEY]: key });
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  error?: { message?: string; status?: string };
};

function base64Of(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

export async function ocrSlices(dataUrls: string[]) {
  const key = await getGeminiKey();
  if (!key) throw new Error("Add your Gemini API key in the Emendor popup to read text from the image.");
  if (dataUrls.length === 0) throw new Error("There is no image to read.");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: OCR_PROMPT },
              ...dataUrls.map((dataUrl) => ({
                inline_data: { mime_type: "image/png", data: base64Of(dataUrl) },
              })),
            ],
          },
        ],
      }),
    },
  );
  const body = (await response.json().catch(() => null)) as GeminiResponse | null;
  if (!response.ok) {
    if (response.status === 400 && /api key/i.test(body?.error?.message ?? "")) {
      throw new Error("Gemini rejected the API key. Check it in the Emendor popup.");
    }
    if (response.status === 403) throw new Error("This Gemini API key is not allowed to use the model.");
    if (response.status === 429) throw new Error("Your Gemini quota is used up for now. Try again later.");
    throw new Error(body?.error?.message || `Gemini returned ${response.status}.`);
  }
  const text = (body?.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!text) throw new Error("Gemini returned no text for this capture.");
  return text;
}
