import { browser } from "wxt/browser";
import { createMagicLink, fetchPlan } from "../lib/api";
import { getGeminiKey, ocrSlices } from "../lib/gemini";
import { signIn, signOut } from "../lib/session";

async function toggleOverlay(tabId: number) {
  try {
    await browser.tabs.sendMessage(tabId, { type: "toggle-overlay" });
    return null;
  } catch {
    // The page was open before the extension loaded, so the content script is not there yet.
  }

  try {
    await browser.scripting.executeScript({
      target: { tabId },
      files: ["/content-scripts/content.js"],
    });
    await browser.tabs.sendMessage(tabId, { type: "toggle-overlay" });
    return null;
  } catch {
    return "Open a normal website first. This shortcut cannot run on the new tab page or Chrome settings.";
  }
}

export default defineBackground(() => {
  browser.commands.onCommand.addListener(async (command) => {
    if (command !== "toggle-overlay") return;
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    await toggleOverlay(tab.id);
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "frame-page") {
      browser.tabs
        .query({ active: true, currentWindow: true })
        .then(async ([tab]) => {
          if (!tab?.id) {
            sendResponse({ ok: false, error: "No page is open." });
            return;
          }
          const error = await toggleOverlay(tab.id);
          sendResponse(error ? { ok: false, error } : { ok: true });
        })
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not frame this page.",
          });
        });
      return true;
    }

    if (message?.type === "capture-viewport") {
      const windowId = sender.tab?.windowId;
      if (windowId === undefined) {
        sendResponse({ ok: false, error: "Could not capture this tab." });
        return undefined;
      }
      browser.tabs
        .captureVisibleTab(windowId, { format: "png" })
        .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not capture this tab.",
          });
        });
      return true;
    }

    if (message?.type === "session-state") {
      fetchPlan()
        .then((state) => sendResponse({ ok: true, ...state }))
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            plan: "free",
            signedIn: false,
            email: null,
            error: error instanceof Error ? error.message : "Could not read the plan.",
          });
        });
      return true;
    }

    if (message?.type === "sign-in") {
      signIn()
        .then(() => fetchPlan())
        .then((state) => sendResponse({ ok: true, ...state }))
        .catch((error: unknown) => {
          sendResponse({ ok: false, error: error instanceof Error ? error.message : "Sign-in failed." });
        });
      return true;
    }

    if (message?.type === "sign-out") {
      signOut()
        .then(() => sendResponse({ ok: true, plan: "free", signedIn: false, email: null }))
        .catch((error: unknown) => {
          sendResponse({ ok: false, error: error instanceof Error ? error.message : "Sign-out failed." });
        });
      return true;
    }

    if (message?.type === "gemini-key-status") {
      getGeminiKey()
        .then((key) => sendResponse({ ok: true, hasKey: Boolean(key) }))
        .catch(() => sendResponse({ ok: true, hasKey: false }));
      return true;
    }

    if (message?.type === "ocr") {
      const slices = Array.isArray(message.slices)
        ? message.slices.filter((value: unknown): value is string => typeof value === "string")
        : [];
      ocrSlices(slices)
        .then((markdown) => sendResponse({ ok: true, markdown }))
        .catch((error: unknown) => {
          sendResponse({ ok: false, error: error instanceof Error ? error.message : "Could not read this capture." });
        });
      return true;
    }

    if (message?.type === "create-magic-link") {
      createMagicLink(message)
        .then((result) => sendResponse({ ok: true, ...result }))
        .catch((error: unknown) => {
          sendResponse({
            ok: false,
            error: error instanceof Error ? error.message : "Could not host this capture.",
          });
        });
      return true;
    }

    return undefined;
  });
});
