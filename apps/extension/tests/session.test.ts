import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { browser } from "wxt/browser";
import { getAccessToken, readSession, signOut } from "../lib/session";

beforeEach(() => fakeBrowser.reset());

describe("session", () => {
  it("returns a token that is not about to expire", async () => {
    await browser.storage.local.set({
      "emendor.session": { accessToken: "fresh", refreshToken: "r", expiresAt: Math.floor(Date.now() / 1000) + 600 },
    });
    expect(await getAccessToken()).toBe("fresh");
  });

  it("ignores a half-written session", async () => {
    await browser.storage.local.set({ "emendor.session": { accessToken: "only" } });
    expect(await readSession()).toBeNull();
    expect(await getAccessToken()).toBeNull();
  });

  it("sign-out forgets the session", async () => {
    await browser.storage.local.set({
      "emendor.session": { accessToken: "a", refreshToken: "r", expiresAt: 1 },
    });
    await signOut();
    expect(await readSession()).toBeNull();
  });
});
