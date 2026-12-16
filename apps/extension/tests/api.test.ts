import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { browser } from "wxt/browser";
import { createMagicLink, fetchPlan } from "../lib/api";

const APP = "http://localhost:3001";
const PNG = "data:image/png;base64,iVBORw0KGgo=";

async function signInAs(token: string, expiresInSeconds = 3600) {
  await browser.storage.local.set({
    "emendor.session": {
      accessToken: token,
      refreshToken: "refresh",
      expiresAt: Math.floor(Date.now() / 1000) + expiresInSeconds,
    },
  });
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  fakeBrowser.reset();
  vi.unstubAllGlobals();
});

describe("fetchPlan", () => {
  it("reports signed out without calling the server", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(await fetchPlan()).toEqual({ plan: "free", email: null, signedIn: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks /api/me with the bearer token", async () => {
    await signInAs("tok");
    const fetch = vi.fn(async () => json(200, { id: "u1", email: "a@example.com", plan: "free" }));
    vi.stubGlobal("fetch", fetch);
    expect(await fetchPlan()).toEqual({ plan: "free", email: "a@example.com", signedIn: true });
    expect(fetch).toHaveBeenCalledWith(`${APP}/api/me`, { headers: { Authorization: "Bearer tok" } });
  });
});

describe("createMagicLink", () => {
  const input = {
    sourceUrl: "https://example.com/page",
    domMarkdown: "page text",
    ocrMarkdown: "gemini text",
    slices: [
      { dataUrl: PNG, width: 10, height: 20 },
      { dataUrl: PNG, width: 10, height: 5 },
    ],
  };

  it("needs a session", async () => {
    await expect(createMagicLink(input)).rejects.toThrow(/Sign in to host/);
  });

  it("creates the capture, uploads every slice in order, then finalizes", async () => {
    await signInAs("tok");
    const calls: { url: string; method: string; body?: unknown }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit = {}) => {
        calls.push({ url, method: init.method ?? "GET", body: init.body });
        if (url === `${APP}/api/captures`) {
          return json(200, {
            id: "cap1",
            expiresAt: "2027-01-15T00:00:00.000Z",
            uploads: [
              { index: 0, key: "u/cap1/0.png", url: "https://store/0" },
              { index: 1, key: "u/cap1/1.png", url: "https://store/1" },
            ],
          });
        }
        if (url.startsWith("https://store/")) return new Response(null, { status: 200 });
        if (url === `${APP}/api/captures/cap1/finalize`) return json(200, { id: "cap1", ready: true });
        throw new Error(`unexpected ${url}`);
      }),
    );

    const result = await createMagicLink(input);
    expect(result).toEqual({ id: "cap1", url: `${APP}/c/cap1`, expiresAt: "2027-01-15T00:00:00.000Z" });
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      `POST ${APP}/api/captures`,
      "PUT https://store/0",
      "PUT https://store/1",
      `POST ${APP}/api/captures/cap1/finalize`,
    ]);
    expect(JSON.parse(calls[0]!.body as string)).toEqual({
      sourceUrl: "https://example.com/page",
      domMarkdown: "page text",
      ocrMarkdown: "gemini text",
      slices: [
        { width: 10, height: 20 },
        { width: 10, height: 5 },
      ],
    });
    expect(calls[1]!.body).toBeInstanceOf(Blob);
    expect((calls[1]!.body as Blob).type).toBe("image/png");
  });

  it("passes the server's limit message through", async () => {
    await signInAs("tok");
    vi.stubGlobal("fetch", vi.fn(async () => json(429, { error: "You have hosted 20 links in the last 30 days." })));
    await expect(createMagicLink(input)).rejects.toThrow("You have hosted 20 links in the last 30 days.");
  });

  it("stops before finalizing when an upload fails", async () => {
    await signInAs("tok");
    const fetch = vi.fn(async (url: string) =>
      url === `${APP}/api/captures`
        ? json(200, { id: "cap1", expiresAt: "x", uploads: [{ index: 0, key: "k", url: "https://store/0" }] })
        : new Response(null, { status: 400 }),
    );
    vi.stubGlobal("fetch", fetch);
    await expect(createMagicLink(input)).rejects.toThrow("Image upload failed.");
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith("/finalize"))).toBe(false);
  });
});
