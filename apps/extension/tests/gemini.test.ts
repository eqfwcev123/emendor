import { GEMINI_MODEL, OCR_PROMPT } from "@emendor/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { getGeminiKey, ocrSlices, setGeminiKey } from "../lib/gemini";

function reply(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
}

describe("Gemini key storage", () => {
  beforeEach(() => fakeBrowser.reset());

  it("trims, stores and clears the key", async () => {
    expect(await getGeminiKey()).toBeNull();
    await setGeminiKey("  abc123  ");
    expect(await getGeminiKey()).toBe("abc123");
    await setGeminiKey("   ");
    expect(await getGeminiKey()).toBeNull();
  });
});

describe("ocrSlices", () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    vi.unstubAllGlobals();
    await setGeminiKey("user-key");
  });

  it("refuses to call Gemini without a key", async () => {
    await setGeminiKey("");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(ocrSlices(["data:image/png;base64,AAAA"])).rejects.toThrow(/Add your Gemini API key/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends the prompt and every slice as base64 PNG with the user's key", async () => {
    const fetch = reply(200, { candidates: [{ content: { parts: [{ text: "# One" }, { text: "\nTwo" }] } }] });
    vi.stubGlobal("fetch", fetch);
    const text = await ocrSlices(["data:image/png;base64,AAAA", "data:image/png;base64,BBBB"]);
    expect(text).toBe("# One\nTwo");

    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`);
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("user-key");
    const body = JSON.parse(init.body as string);
    expect(body.contents[0].parts).toEqual([
      { text: OCR_PROMPT },
      { inline_data: { mime_type: "image/png", data: "AAAA" } },
      { inline_data: { mime_type: "image/png", data: "BBBB" } },
    ]);
  });

  it.each([
    [400, { error: { message: "API key not valid. Please pass a valid API key." } }, /rejected the API key/],
    [403, { error: { message: "Permission denied" } }, /not allowed to use the model/],
    [429, { error: { message: "Resource exhausted" } }, /quota is used up/],
    [500, { error: { message: "Internal error" } }, /Internal error/],
    [503, null, /Gemini returned 503/],
  ])("turns HTTP %i into a plain error", async (status, body, message) => {
    vi.stubGlobal("fetch", reply(status, body));
    await expect(ocrSlices(["data:image/png;base64,AAAA"])).rejects.toThrow(message);
  });

  it("treats an empty answer as an error", async () => {
    vi.stubGlobal("fetch", reply(200, { candidates: [{ content: { parts: [{ text: "  " }] } }] }));
    await expect(ocrSlices(["data:image/png;base64,AAAA"])).rejects.toThrow(/no text/);
  });

  it("rejects an empty capture", async () => {
    await expect(ocrSlices([])).rejects.toThrow(/no image/);
  });
});
