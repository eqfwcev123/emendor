import { browser } from "wxt/browser";

export type SelectMode = "box" | "circle" | "element";

const AUTO_REDACT = "emendor.autoRedact";
const SELECT_MODE = "emendor.selectMode";

/** Automatic redaction is on unless the user turned it off in the popup. */
export async function getAutoRedact(): Promise<boolean> {
  const bag = await browser.storage.local.get(AUTO_REDACT);
  return bag[AUTO_REDACT] !== false;
}

export async function setAutoRedact(on: boolean) {
  await browser.storage.local.set({ [AUTO_REDACT]: on });
}

export async function getSelectMode(): Promise<SelectMode> {
  const bag = await browser.storage.local.get(SELECT_MODE);
  const value = bag[SELECT_MODE];
  return value === "circle" || value === "element" ? value : "box";
}

export async function setSelectMode(mode: SelectMode) {
  await browser.storage.local.set({ [SELECT_MODE]: mode });
}
