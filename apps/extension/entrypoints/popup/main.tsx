import { BILLING_ENABLED, HOSTING_ENABLED, type Plan } from "@emendor/shared";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { getGeminiKey, setGeminiKey } from "../../lib/gemini";
import { appUrl } from "../../lib/session";
import { getAutoRedact, getSelectMode, setAutoRedact, setSelectMode, type SelectMode } from "../../lib/settings";
import { BoxIcon, CheckIcon, CircleIcon, ElementIcon, FrameIcon, LogoMark } from "../../components/icons";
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
  const [mode, setMode] = useState<SelectMode>("box");

  function chooseMode(next: SelectMode) {
    setMode(next);
    void setSelectMode(next);
  }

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
    void getSelectMode()
      .then(setMode)
      .catch(() => setMode("box"));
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

  const modes: { id: SelectMode; label: string; Icon: () => React.ReactElement }[] = [
    { id: "box", label: "Box", Icon: BoxIcon },
    { id: "circle", label: "Circle", Icon: CircleIcon },
    { id: "element", label: "Element", Icon: ElementIcon },
  ];
  const version = browser.runtime.getManifest?.().version ?? "";

  return (
    <main>
      <header className="head">
        <LogoMark size={26} />
        <div>
          <h1>Emendor</h1>
          <p className="tagline">Screens and text, ready for your AI chat</p>
        </div>
      </header>

      <section className="capture">
        <button className="frame" type="button" onClick={() => void framePage()}>
          <FrameIcon />
          Capture this page
          <span className="grow" />
          {shortcut ? <span className="kbd">{shortcut}</span> : null}
        </button>
        {shortcut === "" ? (
          <p className="hint center">
            No shortcut is set.{" "}
            <button type="button" className="link" onClick={() => void openShortcuts()}>
              Set one
            </button>
          </p>
        ) : null}
        <div className="modes" role="group" aria-label="Start in mode">
          {modes.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} onClick={() => chooseMode(id)}>
              <Icon />
              {label}
            </button>
          ))}
        </div>
        <p className="hint center">Starts in {modes.find((item) => item.id === mode)?.label} mode · switch with B, C or E</p>
        {error ? <p className="error">{error}</p> : null}
      </section>

      <section className="row">
        <div className="grow">
          <label htmlFor="auto-redact" className="title">
            Hide personal data
          </label>
          <p className="hint" id="auto-redact-hint">
            Emails, phone numbers, card numbers and API keys are blacked out before anything is copied.
          </p>
        </div>
        <input
          id="auto-redact"
          className="switch"
          type="checkbox"
          role="switch"
          aria-describedby="auto-redact-hint"
          checked={autoRedact}
          onChange={(event) => {
            const on = event.target.checked;
            setAutoRedactState(on);
            void setAutoRedact(on);
          }}
        />
      </section>

      <section className="gemini">
        <div className="title-row">
          <label htmlFor="gemini-key" className="title">
            Read text from images
          </label>
          <span className="tag">Optional</span>
        </div>
        <p className="hint">For charts and screenshots inside pages. Uses your own Gemini key, kept in this browser.</p>
        {hasKey ? (
          <div className="saved">
            <span className="ok">
              <CheckIcon />
              Key saved
            </span>
            <button type="button" className="quiet" onClick={() => void removeKey()}>
              Remove
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => void saveKey(event)}>
            <input
              id="gemini-key"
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
        {keyNote ? <p className="hint">{keyNote}</p> : null}
        {hasKey ? null : (
          <a className="small-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Get a free key from Google AI Studio
          </a>
        )}
      </section>

      {HOSTING_ENABLED ? (
        <section className="account">
          {email ? <p className="hint">{email}</p> : null}
          {signedIn ? (
            <button type="button" className="quiet" onClick={() => void signOut()}>
              Sign out
            </button>
          ) : (
            <button type="button" className="quiet" onClick={() => void signIn()}>
              Sign in
            </button>
          )}
          {BILLING_ENABLED ? (
            <button type="button" className="quiet" onClick={() => void openBilling()}>
              {plan === "pro" ? "Pro" : "Upgrade"}
            </button>
          ) : signedIn ? (
            <button type="button" className="quiet" onClick={() => void openLibrary()}>
              Library
            </button>
          ) : null}
        </section>
      ) : null}

      <footer className="foot">
        <span>{version ? `v${version} · ` : ""}No account needed</span>
        <a href={`${appUrl()}/privacy`} target="_blank" rel="noreferrer">
          Privacy
        </a>
      </footer>
    </main>
  );
}

const root = document.querySelector("#root");
if (root) createRoot(root).render(<Popup />);
