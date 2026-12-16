import { beforeEach, describe, expect, it } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { browser } from "wxt/browser";
import { getAutoRedact, getSelectMode, setAutoRedact, setSelectMode } from "../lib/settings";

beforeEach(() => fakeBrowser.reset());

describe("settings", () => {
  it("auto-redaction is on until turned off", async () => {
    expect(await getAutoRedact()).toBe(true);
    await setAutoRedact(false);
    expect(await getAutoRedact()).toBe(false);
    await setAutoRedact(true);
    expect(await getAutoRedact()).toBe(true);
  });

  it("selection mode defaults to box and ignores unknown values", async () => {
    expect(await getSelectMode()).toBe("box");
    await setSelectMode("circle");
    expect(await getSelectMode()).toBe("circle");
    await browser.storage.local.set({ "emendor.selectMode": "lasso" });
    expect(await getSelectMode()).toBe("box");
  });
});
