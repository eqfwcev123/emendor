import { BILLING_ENABLED, HOSTING_ENABLED, COPY, type Plan } from "@emendor/shared";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { getGeminiKey, setGeminiKey } from "../../lib/gemini";
import { appUrl } from "../../lib/session";
import { getAutoRedact, setAutoRedact } from "../../lib/settings";
import "./style.css";

function Popup() {
  const [plan, setPlan] = useState<Plan>("free");
  const [email, setEmail] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  const [shortcut, setShortcut] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [keyNote, setKeyNote] = useState("");
  const [autoRedact, setAutoRedactState] = useState(true);

  async function refresh() {
    try {
      const response = await browser.runtime.sendMessage({ type: "session-state" });
      setSignedIn(Boolean(response?.signedIn));
      setPlan(response?.plan === "pro" ? "pro" : "free");
      setEmail(response?.email ?? null);
      setError(response?.ok === false ? response.error || "" : "");
    } catch (cause) {
      // The background worker can be asleep or reloading. Say so instead of
      // leaving the popup looking empty.
      setError(cause instanceof Error ? cause.message : "Could not reach the extension background.");
    }
  }

  useEffect(() => {
    void getAutoRedact()
      .then(setAutoRedactState)
      .catch(() => setAutoRedactState(true));
    void getGeminiKey()
      .then((key) => setHasKey(Boolean(key)))
      .catch(() => setHasKey(false));
    void refresh();
    // The shortcut line is a nicety. A missing or failing commands API must not
    // throw out of the effect, because that unmounts the popup and renders blank.
    void (async () => {
      try {
        const commands = await browser.commands?.getAll?.();
        if (!commands) {
          setShortcut(null);
          return;
        }
        const command = commands.find((item) => item.name === "toggle-overlay");
        setShortcut(command?.shortcut ?? "");
      } catch {
        setShortcut(null);
      }
    })();
  }, []);

  async function framePage() {
    setError("");
    const response = await browser.runtime.sendMessage({ type: "frame-page" });
    if (!response?.ok) {
      setError(response?.error || "Could not frame this page.");
      return;
    }
    window.close();
  }

  async function openShortcuts() {
    await browser.tabs.create({ url: "chrome://extensions/shortcuts" });
  }

  async function signIn() {
    setError("");
    const response = await browser.runtime.sendMessage({ type: "sign-in" });
    if (!response?.ok) {
      setError(response?.error || "Sign-in failed.");
      return;
    }
    await refresh();
  }

  async function signOut() {
    await browser.runtime.sendMessage({ type: "sign-out" });
    await refresh();
  }

  async function openBilling() {
    await browser.tabs.create({ url: `${appUrl()}/billing` });
  }

  async function openLibrary() {
    await browser.tabs.create({ url: `${appUrl()}/library` });
  }

  async function saveKey(event: React.FormEvent) {
    event.preventDefault();
    if (!keyDraft.trim()) return;
    await setGeminiKey(keyDraft);
    setKeyDraft("");
    setHasKey(true);
    setKeyNote("Saved in this browser. Only Google sees it.");
  }

  async function removeKey() {
    await setGeminiKey("");
    setHasKey(false);
    setKeyNote("Removed.");
  }

  return (
    <main>
      <h1>Emendor</h1>
      {HOSTING_ENABLED ? <p className="readout">{plan === "pro" ? "Pro" : "Free"}</p> : null}
      {HOSTING_ENABLED && email ? <p className="readout">{email}</p> : null}
      <p>{shortcut ? `Shortcut: ${shortcut}` : shortcut === "" ? "Ctrl+Shift+X is not assigned in this Chrome." : COPY.shortcutHint}</p>
      {error ? <p className="error">{error}</p> : null}
      <button className="frame" type="button" onClick={() => void framePage()}>
        Frame this page
      </button>
      {shortcut === "" ? (
        <p>
          <button type="button" onClick={() => void openShortcuts()}>
            Set shortcut
          </button>
        </p>
      ) : null}
      {HOSTING_ENABLED ? (
      <p>
        {signedIn ? (
          <button type="button" onClick={() => void signOut()}>
            Sign out
          </button>
        ) : (
          <button type="button" onClick={() => void signIn()}>
            Sign in
          </button>
        )}
        {BILLING_ENABLED ? (
          <button type="button" onClick={() => void openBilling()}>
            Upgrade
          </button>
        ) : signedIn ? (
          <button type="button" onClick={() => void openLibrary()}>
            Library
          </button>
        ) : null}
      </p>
      ) : null}
      <label className="toggle">
        <input
          type="checkbox"
          checked={autoRedact}
          onChange={(event) => {
            const on = event.target.checked;
            setAutoRedactState(on);
            void setAutoRedact(on);
          }}
        />
        <span>
          Hide emails, phone numbers, card numbers and keys automatically
        </span>
      </label>
      <section className="gemini">
        <h2>Read text with Gemini</h2>
        {hasKey ? (
          <p>
            <span className="readout">Key saved</span>
            <button type="button" className="quiet" onClick={() => void removeKey()}>
              Remove
            </button>
          </p>
        ) : (
          <form onSubmit={(event) => void saveKey(event)}>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Paste your Gemini API key"
              aria-label="Gemini API key"
              value={keyDraft}
              onChange={(event) => setKeyDraft(event.target.value)}
            />
            <button type="submit">Save</button>
          </form>
        )}
        <p className="hint">
          Your key stays in this browser and is sent only to Google. Get one free at{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            aistudio.google.com/apikey
          </a>
          .
        </p>
        {keyNote ? <p className="hint">{keyNote}</p> : null}
      </section>
    </main>
  );
}

const root = document.querySelector("#root");
if (root) createRoot(root).render(<Popup />);
