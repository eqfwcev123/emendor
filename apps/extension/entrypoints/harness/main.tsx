import type { SelectMode } from "../../lib/settings";
/**
 * Development harness for the overlay UI.
 *
 * It mounts the real Editor and SnipOverlay with a synthetic capture so the
 * arrangement can be iterated on a plain page, with no extension reload and no
 * re-snipping between changes. It deliberately does NOT exercise capture,
 * stitching or the real background script — see `lib/capture.ts` for those.
 *
 * Open it at chrome-extension://<id>/harness.html while `pnpm dev:extension`
 * runs, or serve `.output/chrome-mv3` over http and open /harness.html.
 */
import "@fontsource/atkinson-hyperlegible/400.css";
import "@fontsource/atkinson-hyperlegible/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import type { Plan } from "@emendor/shared";
import "../../styles/overlay.css";

type Stub = { type: string; [key: string]: unknown };

// Stand in for the background script before any module reads `wxt/browser`.
const runtimeStub = {
  async sendMessage(message: Stub) {
    if (message.type === "sign-in") return { ok: true, plan: "pro", signedIn: true, email: "you@example.com" };
    if (message.type === "session-state") return { ok: true, plan: "free", signedIn: false, email: null };
    if (message.type === "create-magic-link") {
      await new Promise((resolve) => setTimeout(resolve, 350));
      return { ok: true, id: "harness", url: "http://localhost:3001/c/harness" };
    }
    return { ok: false, error: "The harness does not run captures." };
  },
  onMessage: { addListener() {}, removeListener() {} },
};

const global = globalThis as unknown as { chrome?: unknown; browser?: unknown };
if (!global.chrome) global.chrome = { runtime: runtimeStub, storage: { local: {} } };
if (!global.browser) global.browser = global.chrome;

const { Editor } = await import("../../components/Editor");
const { SnipOverlay } = await import("../../components/SnipOverlay");

const SAMPLE = `## Checkout error rate
Sprint 42 · acme.example

| Hour | Errors |
| --- | --- |
| 09:00 | 11 |
| 10:00 | 48 |

The error rate is 2.4%.`;

/** A recognisable stand-in capture, tall enough to exercise slicing. */
function makeCapture(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#e6e8e1";
  ctx.fillRect(0, 0, width, height);

  const band = 520;
  for (let top = 0; top < height; top += band) {
    const screen = Math.floor(top / band) + 1;

    ctx.fillStyle = "#d8dad1";
    ctx.fillRect(0, top, width, 44);
    ctx.fillStyle = "#3a382f";
    ctx.font = "16px 'JetBrains Mono', monospace";
    ctx.fillText(`acme.example / dashboards / checkout — screen ${screen}`, 24, top + 29);

    ctx.fillStyle = "#141311";
    ctx.font = "bold 30px 'Atkinson Hyperlegible', sans-serif";
    ctx.fillText("Checkout error rate", 24, top + 100);
    ctx.fillStyle = "#a03a22";
    ctx.font = "bold 30px 'JetBrains Mono', monospace";
    ctx.fillText("2.4%", width - 120, top + 100);

    const heights = [0.22, 0.34, 0.28, 0.96, 0.61, 0.44, 0.39];
    heights.forEach((value, index) => {
      const barWidth = (width - 48) / heights.length - 10;
      const barHeight = value * 150;
      ctx.fillStyle = value > 0.9 ? "#a03a22" : "#8c7348";
      ctx.fillRect(24 + index * (barWidth + 10), top + 290 - barHeight, barWidth, barHeight);
    });

    ctx.fillStyle = "#4a4840";
    ctx.font = "15px 'Atkinson Hyperlegible', sans-serif";
    ctx.fillText("Reported by ops@acme.example — redact me", 24, top + 340);

    ctx.strokeStyle = "#b9bbb2";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(24, top + band - 12);
    ctx.lineTo(width - 24, top + band - 12);
    ctx.stroke();
  }
  return canvas;
}

function Harness() {
  const [view, setView] = useState<"editor" | "snip" | "scroll">("editor");
  const [mode, setMode] = useState<SelectMode>("box");
  const [plan, setPlan] = useState<Plan>("free");
  const [kind, setKind] = useState<"region" | "scroll">("scroll");
  const [signedIn, setSignedIn] = useState(false);
  const [size, setSize] = useState<[number, number]>([1480, 3120]);
  const [canvas, setCanvas] = useState(() => makeCapture(1480, 3120));
  const [count, setCount] = useState(2);

  function reset(width: number, height: number) {
    setSize([width, height]);
    setCanvas(makeCapture(width, height));
  }

  const limit = plan === "pro" ? 15 : 3;

  return (
    <>
      <div
        data-testid="controls"
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          top: 0,
          zIndex: 2147483647,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 10,
          padding: "8px 12px",
          background: "#0d0c0b",
          color: "#f3f0ea",
          font: "13px 'JetBrains Mono', monospace",
          borderBottom: "1px solid #4a453f",
        }}
      >
        <strong>harness</strong>
        <select data-testid="view" value={view} onChange={(event) => setView(event.target.value as typeof view)}>
          <option value="editor">editor</option>
          <option value="snip">snip · idle</option>
          <option value="scroll">snip · recording</option>
        </select>
        <select value={plan} onChange={(event) => setPlan(event.target.value as Plan)}>
          <option value="free">free</option>
          <option value="pro">pro</option>
        </select>
        <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
          <option value="region">region</option>
          <option value="scroll">scroll</option>
        </select>
        <label>
          <input type="checkbox" checked={signedIn} onChange={(event) => setSignedIn(event.target.checked)} /> signed in
        </label>
        <button type="button" data-testid="size-tall" onClick={() => reset(1480, 3120)}>
          tall 1480×3120
        </button>
        <button type="button" data-testid="size-short" onClick={() => reset(842, 510)}>
          short 842×510
        </button>
        {view === "scroll" ? (
          <label>
            screens
            <input
              type="number"
              min={1}
              max={limit}
              value={count}
              style={{ width: 56, marginLeft: 6 }}
              onChange={(event) => setCount(Number(event.target.value))}
            />
          </label>
        ) : null}
        <span style={{ opacity: 0.6 }}>
          {size[0]} × {size[1]}
        </span>
      </div>

      {view === "editor" ? (
        <Editor
          canvas={canvas}
          markdown={SAMPLE}
          plan={plan}
          kind={kind}
          signedIn={signedIn}
          onCanvas={setCanvas}
          onSignedIn={(next) => {
            setPlan(next);
            setSignedIn(true);
          }}
          onClose={() => setView("snip")}
        />
      ) : (
        <SnipOverlay
          recording={
            view === "scroll"
              ? {
                  count: Math.min(count, limit),
                  limit,
                  busy: false,
                  atEnd: false,
                  note: "Scroll down adds the next screen.",
                }
              : null
          }
          error=""
          mode={mode}
          onMode={setMode}
          onRegion={() => setView("editor")}
          onElement={() => setView("editor")}
          onScroll={() => setView("scroll")}
          onScrollDown={() => setCount((value) => Math.min(limit, value + 1))}
          onScrollDone={() => setView("editor")}
          onCancel={() => setView("snip")}
          onClose={() => setView("snip")}
        />
      )}
    </>
  );
}

/**
 * `?shadow=1` mounts the overlay inside a shadow root with the stylesheet
 * adopted into it, the way createShadowRootUi does in the content script.
 * Without it the harness renders in the light DOM, which hides any bug that
 * only appears behind a shadow boundary.
 */
function mountPoint() {
  const page = document.getElementById("page");
  if (!page) return null;
  if (new URLSearchParams(location.search).get("shadow") !== "1") return page;

  const host = document.createElement("div");
  host.id = "shadow-host";
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });

  for (const sheet of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
    const copy = document.createElement("link");
    copy.rel = "stylesheet";
    copy.href = sheet.href;
    shadow.append(copy);
  }
  for (const style of document.querySelectorAll("style")) {
    shadow.append(style.cloneNode(true));
  }

  const inner = document.createElement("div");
  shadow.append(inner);
  return inner;
}

const target = mountPoint();
if (target) createRoot(target).render(<Harness />);
