import { COPY, type Plan } from "@emendor/shared";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { appUrl } from "../../lib/session";
import "./style.css";

function Popup() {
  const [plan, setPlan] = useState<Plan>("free");
  const [email, setEmail] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  const [shortcut, setShortcut] = useState<string | null>(null);

  async function refresh() {
    const response = await browser.runtime.sendMessage({ type: "session-state" });
    setSignedIn(Boolean(response?.signedIn));
    setPlan(response?.plan === "pro" ? "pro" : "free");
    setEmail(response?.email ?? null);
    setError(response?.ok === false ? response.error || "" : "");
  }

  useEffect(() => {
    void refresh();
    void browser.commands.getAll().then((commands) => {
      const command = commands.find((item) => item.name === "toggle-overlay");
      setShortcut(command?.shortcut ?? "");
    });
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

  return (
    <main>
      <h1>Emendor</h1>
      <p className="readout">{plan === "pro" ? "Pro" : "Free"}</p>
      {email ? <p className="readout">{email}</p> : null}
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
        <button type="button" onClick={() => void openBilling()}>
          Upgrade
        </button>
      </p>
    </main>
  );
}

const root = document.querySelector("#root");
if (root) createRoot(root).render(<Popup />);
