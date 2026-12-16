import { BILLING_ENABLED, HOSTING_ENABLED, FREE_SCROLL_FRAMES, PRO_SCROLL_FRAMES, sliceOffsets, type Plan } from "@emendor/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { copyImage, copyLabel, copyStatus, copyText, payloadMarkdown } from "../lib/clipboard";
import { cropCanvas, sliceCanvas } from "../lib/capture";
import {
  CheckIcon,
  CloseIcon,
  CropIcon,
  ImageIcon,
  LogoMark,
  ReadTextIcon,
  RedactIcon,
  RedoIcon,
  ShieldIcon,
  ShieldOffIcon,
  TextIcon,
  UndoIcon,
} from "./icons";

type Tool = "crop" | "redact" | null;

/** What automatic redaction hid when the capture was taken, so Undo can bring it back. */
export type AutoRedaction = {
  /** The capture before anything was blacked out. */
  original: HTMLCanvasElement;
  /** The page text before matches were replaced. */
  rawMarkdown: string;
  /** For example "Hid 2 items: 1 email, 1 key". */
  summary: string;
};
type ImageBox = { x: number; y: number; width: number; height: number };
type Edge = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

const EDGES: Edge[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const COPY_KEY = IS_MAC ? "⌘C" : "Ctrl+C";
const UNDO_HINT = IS_MAC ? "Undo (⌘Z)" : "Undo (Ctrl+Z)";
const REDO_HINT = IS_MAC ? "Redo (⇧⌘Z)" : "Redo (Ctrl+Shift+Z)";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function drawnBox(origin: { x: number; y: number }, point: { x: number; y: number }, maxWidth: number, maxHeight: number): ImageBox {
  const x = clamp(Math.min(origin.x, point.x), 0, maxWidth);
  const y = clamp(Math.min(origin.y, point.y), 0, maxHeight);
  const right = clamp(Math.max(origin.x, point.x), 0, maxWidth);
  const bottom = clamp(Math.max(origin.y, point.y), 0, maxHeight);
  return { x, y, width: right - x, height: bottom - y };
}

function resizeBox(box: ImageBox, point: { x: number; y: number }, edge: Edge, maxWidth: number, maxHeight: number): ImageBox {
  let left = box.x;
  let top = box.y;
  let right = box.x + box.width;
  let bottom = box.y + box.height;
  if (edge.includes("w")) left = point.x;
  if (edge.includes("e")) right = point.x;
  if (edge.includes("n")) top = point.y;
  if (edge.includes("s")) bottom = point.y;
  left = clamp(Math.min(left, right - 8), 0, maxWidth);
  top = clamp(Math.min(top, bottom - 8), 0, maxHeight);
  right = clamp(Math.max(right, left + 8), 0, maxWidth);
  bottom = clamp(Math.max(bottom, top + 8), 0, maxHeight);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function cloneCanvas(source: HTMLCanvasElement) {
  const copy = document.createElement("canvas");
  copy.width = source.width;
  copy.height = source.height;
  const context = copy.getContext("2d");
  if (!context) throw new Error("Could not copy the capture.");
  context.drawImage(source, 0, 0);
  return copy;
}

function CropFrame({
  canvas,
  box,
  onChange,
}: {
  canvas: HTMLCanvasElement;
  box: ImageBox;
  onChange: (box: ImageBox) => void;
}) {
  const [frame, setFrame] = useState({ left: 0, top: 0, width: 1, height: 1 });
  const boxRef = useRef(box);
  boxRef.current = box;

  useLayoutEffect(() => {
    const measure = () => {
      const slot = canvas.parentElement;
      if (!slot) return;
      const bounds = canvas.getBoundingClientRect();
      const slotBounds = slot.getBoundingClientRect();
      setFrame({
        left: bounds.left - slotBounds.left,
        top: bounds.top - slotBounds.top,
        width: bounds.width,
        height: bounds.height,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    const scroller = canvas.closest(".shell-body");
    scroller?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      scroller?.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [canvas]);

  function toImage(event: { clientX: number; clientY: number }) {
    const bounds = canvas.getBoundingClientRect();
    return {
      x: clamp(((event.clientX - bounds.left) / Math.max(1, bounds.width)) * canvas.width, 0, canvas.width),
      y: clamp(((event.clientY - bounds.top) / Math.max(1, bounds.height)) * canvas.height, 0, canvas.height),
    };
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const layer = event.currentTarget;
    const edge = (event.target as HTMLElement).dataset.edge as Edge | undefined;
    const origin = toImage(event);
    const initial = boxRef.current;
    let latest = initial;
    let moved = false;
    layer.setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      const point = toImage(ev);
      if (Math.hypot(point.x - origin.x, point.y - origin.y) >= 8) moved = true;
      latest = edge ? resizeBox(initial, point, edge, canvas.width, canvas.height) : drawnBox(origin, point, canvas.width, canvas.height);
      onChange(latest);
    };
    const finish = () => {
      layer.removeEventListener("pointermove", move);
      layer.removeEventListener("pointerup", finish);
      layer.removeEventListener("pointercancel", finish);
      onChange(!moved || latest.width < 8 || latest.height < 8 ? initial : latest);
    };
    layer.addEventListener("pointermove", move);
    layer.addEventListener("pointerup", finish);
    layer.addEventListener("pointercancel", finish);
  }

  const scaleX = frame.width / canvas.width;
  const scaleY = frame.height / canvas.height;
  const view = {
    left: box.x * scaleX,
    top: box.y * scaleY,
    width: box.width * scaleX,
    height: box.height * scaleY,
  };

  return (
    <div
      className="crop-layer"
      style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
      onPointerDown={onPointerDown}
    >
      <div className="crop-shade" style={{ left: 0, top: 0, width: frame.width, height: view.top }} />
      <div className="crop-shade" style={{ left: 0, top: view.top, width: view.left, height: view.height }} />
      <div
        className="crop-shade"
        style={{ left: view.left + view.width, top: view.top, width: Math.max(0, frame.width - view.left - view.width), height: view.height }}
      />
      <div
        className="crop-shade"
        style={{ left: 0, top: view.top + view.height, width: frame.width, height: Math.max(0, frame.height - view.top - view.height) }}
      />
      <div className="crop-frame" style={{ left: view.left, top: view.top, width: view.width, height: view.height }}>
        {EDGES.map((edge) => (
          <button key={edge} type="button" className={`crop-handle ${edge}`} data-edge={edge} aria-label={`Adjust ${edge} edge`} />
        ))}
      </div>
    </div>
  );
}

export function Editor({
  canvas,
  markdown,
  autoRedaction = null,
  plan,
  kind,
  signedIn,
  onCanvas,
  onSignedIn,
  onClose,
}: {
  canvas: HTMLCanvasElement;
  markdown: string;
  autoRedaction?: AutoRedaction | null;
  plan: Plan;
  kind: "region" | "scroll";
  signedIn: boolean;
  onCanvas: (canvas: HTMLCanvasElement) => void;
  onSignedIn: (plan: Plan) => void;
  onClose: () => void;
}) {
  const slotRef = useRef<HTMLDivElement>(null);
  const onCanvasRef = useRef(onCanvas);
  onCanvasRef.current = onCanvas;
  const [tool, setTool] = useState<Tool>(null);
  const [cropBox, setCropBox] = useState<ImageBox | null>(null);
  const historyRef = useRef<HTMLCanvasElement[]>([]);
  const indexRef = useRef(0);
  const historyLock = useRef(false);
  const [historyTick, setHistoryTick] = useState(0);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [slices, setSlices] = useState<HTMLCanvasElement[] | null>(null);
  const [payload, setPayload] = useState("");
  const [copiedSlice, setCopiedSlice] = useState(-1);
  // Which clipboard write the copy button does next: each slice, then the text.
  const [copyStep, setCopyStep] = useState(0);
  // Text Gemini read from the current image. It is dropped whenever the image
  // changes, because it would describe pixels that are no longer there.
  const [ocrText, setOcrText] = useState<string | null>(null);
  // Redaction only blacks out pixels. The text taken from the page still holds
  // what was under the box, so once anything is redacted that text is dropped.
  const [redacted, setRedacted] = useState(false);
  const [hasGeminiKey, setHasGeminiKey] = useState(false);
  // Every image made from the auto-redacted capture (by crop or redact) is
  // tracked, so the editor always knows whether the hidden items are back.
  const coveredRef = useRef(new WeakSet<HTMLCanvasElement>());
  const startedRef = useRef(false);
  // The capture as automatic redaction left it, for "Hide them".
  const firstRedactedRef = useRef<HTMLCanvasElement | null>(null);
  if (!startedRef.current && autoRedaction) {
    coveredRef.current.add(canvas);
    firstRedactedRef.current ??= canvas;
  }
  const autoActive = autoRedaction !== null && coveredRef.current.has(canvas);
  const pageText = autoRedaction && !autoActive ? autoRedaction.rawMarkdown : markdown;
  const text = ocrText ?? (redacted ? "" : pageText);
  useEffect(() => {
    setCopyStep(0);
  }, [canvas, text]);
  const sliceCount = sliceOffsets(canvas.height).length;

  /** Shows a new image. It stays redacted if the one it was made from was, unless `inherit` is false. */
  function present(entry: HTMLCanvasElement, record = true, inherit = true) {
    if (inherit && coveredRef.current.has(canvas)) coveredRef.current.add(entry);
    if (record) {
      historyRef.current = historyRef.current.slice(0, indexRef.current + 1);
      historyRef.current.push(entry);
      if (historyRef.current.length > 25) {
        historyRef.current.shift();
        indexRef.current = historyRef.current.length - 1;
      } else {
        indexRef.current = historyRef.current.length - 1;
      }
    }
    historyLock.current = true;
    setHistoryTick((tick) => tick + 1);
    setTool(null);
    setCropBox(null);
    onCanvasRef.current(entry);
  }

  useEffect(() => {
    void browser.runtime
      .sendMessage({ type: "gemini-key-status" })
      .then((response) => setHasGeminiKey(Boolean(response?.hasKey)))
      .catch(() => setHasGeminiKey(false));
  }, []);

  useEffect(() => {
    setOcrText(null);
  }, [canvas]);

  useEffect(() => {
    if (historyLock.current) {
      historyLock.current = false;
      return;
    }
    if (historyRef.current.length === 0 || historyRef.current[indexRef.current] !== canvas) {
      // The first entry of an auto-redacted capture is the unredacted original,
      // one Undo away.
      historyRef.current = !startedRef.current && autoRedaction ? [autoRedaction.original, canvas] : [canvas];
      indexRef.current = historyRef.current.length - 1;
      setHistoryTick((tick) => tick + 1);
    }
    startedRef.current = true;
  }, [canvas]);

  // Show the whole image when it can be read that way: never larger than its
  // real size, and as large as the space allows. A long scroll capture would be
  // a thin strip at full height, so it keeps the width and scrolls instead.
  useLayoutEffect(() => {
    const body = slotRef.current?.parentElement;
    if (!body) return;
    const fit = () => {
      const availableWidth = Math.max(40, body.clientWidth - 40);
      const availableHeight = Math.max(40, body.clientHeight - 40);
      const natural = canvas.width / (window.devicePixelRatio || 1);
      const aspect = canvas.height / Math.max(1, canvas.width);
      const byWidth = Math.min(availableWidth, natural);
      const byHeight = Math.min(byWidth, availableHeight / aspect);
      const width = byHeight >= byWidth * 0.5 ? byHeight : byWidth;
      canvas.style.width = `${Math.floor(width)}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(body);
    return () => observer.disconnect();
  }, [canvas]);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    canvas.style.height = "auto";
    canvas.style.display = "block";
    canvas.style.cursor = tool === "redact" ? "crosshair" : "default";
    if (canvas.parentElement !== slot) {
      Array.from(slot.children).forEach((child) => {
        if (child !== canvas && !child.classList.contains("crop-layer")) child.remove();
      });
      slot.prepend(canvas);
    }
    if (tool !== "redact") return;

    let start: { x: number; y: number } | null = null;
    let rubber: HTMLDivElement | null = null;

    function imagePoint(event: PointerEvent) {
      const bounds = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
        y: ((event.clientY - bounds.top) / bounds.height) * canvas.height,
      };
    }

    function onDown(event: PointerEvent) {
      if (!slot) return;
      start = imagePoint(event);
      rubber = document.createElement("div");
      rubber.className = "rubber redact";
      slot.append(rubber);
    }

    function placeRubber(event: PointerEvent) {
      if (!start || !rubber || !slot) return;
      const current = imagePoint(event);
      const bounds = canvas.getBoundingClientRect();
      const slotBounds = slot.getBoundingClientRect();
      const left = bounds.left - slotBounds.left + (Math.min(start.x, current.x) / canvas.width) * bounds.width;
      const width = (Math.abs(current.x - start.x) / canvas.width) * bounds.width;
      const top = bounds.top - slotBounds.top + (Math.min(start.y, current.y) / canvas.height) * bounds.height;
      const height = (Math.abs(current.y - start.y) / canvas.height) * bounds.height;
      rubber.style.left = `${left}px`;
      rubber.style.top = `${top}px`;
      rubber.style.width = `${width}px`;
      rubber.style.height = `${height}px`;
    }

    function onUp(event: PointerEvent) {
      if (!start) return;
      const current = imagePoint(event);
      const rect = {
        x: Math.min(start.x, current.x),
        y: Math.min(start.y, current.y),
        width: Math.abs(current.x - start.x),
        height: Math.abs(current.y - start.y),
      };
      start = null;
      rubber?.remove();
      rubber = null;
      if (rect.width < 4 || rect.height < 4) return;
      const next = cloneCanvas(canvas);
      const context = next.getContext("2d");
      if (!context) return;
      context.fillStyle = "#141311";
      context.fillRect(rect.x, rect.y, rect.width, rect.height);
      if (coveredRef.current.has(canvas)) coveredRef.current.add(next);
      setRedacted(true);
      historyLock.current = true;
      historyRef.current = historyRef.current.slice(0, indexRef.current + 1);
      historyRef.current.push(next);
      if (historyRef.current.length > 25) historyRef.current.shift();
      indexRef.current = historyRef.current.length - 1;
      setHistoryTick((tick) => tick + 1);
      setTool(null);
      setCropBox(null);
      onCanvasRef.current(next);
    }

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", placeRubber);
    window.addEventListener("pointerup", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", placeRubber);
      window.removeEventListener("pointerup", onUp);
      rubber?.remove();
    };
  }, [canvas, tool]);

  async function copy() {
    setError("");
    setLink("");
    // A new sequence starts from the current image and text.
    const fresh = copyStep === 0 || !slices || !payload;
    const images = fresh ? sliceCanvas(canvas) : slices;
    const payloadText = fresh ? payloadMarkdown(text, images.length, location.href) : payload;
    const step = fresh ? 0 : copyStep;
    try {
      if (step < images.length) {
        await copyImage(images[step]!);
        setCopiedSlice(step);
      } else {
        await copyText(payloadText);
        setCopiedSlice(-1);
      }
      setStatus(copyStatus(step, images.length, COPY_KEY));
      setSlices(images);
      setPayload(payloadText);
      setCopyStep(step >= images.length ? 0 : step + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not copy.");
    }
  }

  async function copySlice(index: number) {
    const images = slices ?? sliceCanvas(canvas);
    if (!slices) setSlices(images);
    const slice = images[index];
    if (!slice) return;
    setError("");
    setLink("");
    try {
      await copyImage(slice);
      setCopiedSlice(index);
      setStatus(`Slice ${index + 1} is on the clipboard.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not copy that slice.");
    }
  }

  async function host() {
    setBusy(true);
    setError("");
    setStatus("");
    setLink("");
    const images = sliceCanvas(canvas).map((slice) => ({
      dataUrl: slice.toDataURL("image/png"),
      width: slice.width,
      height: slice.height,
    }));
    const response = await browser.runtime.sendMessage({
      type: "create-magic-link",
      sourceUrl: location.href,
      domMarkdown: redacted ? "" : pageText,
      ocrMarkdown: ocrText ?? undefined,
      slices: images,
    });
    setBusy(false);
    if (!response?.ok) {
      setError(response?.error || "Could not host this capture.");
      return;
    }
    setLink(response.url);
    setStatus("");
    try {
      await navigator.clipboard.writeText(response.url);
    } catch {
      // The link stays on the status line, so it can still be read off the screen.
    }
  }

  async function readText() {
    setError("");
    setStatus("");
    setLink("");
    if (!hasGeminiKey) {
      const check = await browser.runtime.sendMessage({ type: "gemini-key-status" }).catch(() => null);
      if (!check?.hasKey) {
        setError("Add your Gemini API key in the Emendor toolbar popup, then press Read text again.");
        return;
      }
      setHasGeminiKey(true);
    }
    setBusy(true);
    setStatus("Gemini is reading the image.");
    const response = await browser.runtime
      .sendMessage({ type: "ocr", slices: sliceCanvas(canvas).map((slice) => slice.toDataURL("image/png")) })
      .catch((cause: unknown) => ({ ok: false, error: cause instanceof Error ? cause.message : "" }));
    setBusy(false);
    setStatus("");
    if (!response?.ok || typeof response.markdown !== "string") {
      setError(response?.error || "Could not read this capture.");
      return;
    }
    setOcrText(response.markdown);
    setPayload("");
    setSlices(null);
    setStatus(HOSTING_ENABLED ? "Read with Gemini. Copy and Magic link now use this text." : "Read with Gemini. Copy now uses this text.");
  }

  async function signIn() {
    setError("");
    setStatus("");
    const response = await browser.runtime.sendMessage({ type: "sign-in" });
    if (!response?.ok) {
      setError(response?.error || "Sign-in failed.");
      return;
    }
    const nextPlan: Plan = response.plan === "pro" ? "pro" : "free";
    onSignedIn(nextPlan);
    setStatus("Signed in. Magic link hosts this capture for 30 days.");
  }

  const historySize = historyRef.current.length;
  const historyIndex = Math.min(indexRef.current, Math.max(0, historySize - 1));
  const canBack = historyIndex > 0;
  const canForward = historyIndex < historySize - 1;

  function stepHistory(direction: number) {
    const nextIndex = indexRef.current + direction;
    if (nextIndex < 0 || nextIndex >= historyRef.current.length) return;
    indexRef.current = nextIndex;
    historyLock.current = true;
    setHistoryTick((tick) => tick + 1);
    setTool(null);
    setCropBox(null);
    onCanvasRef.current(historyRef.current[nextIndex]);
  }

  function showHidden() {
    if (!autoRedaction) return;
    setStatus("");
    present(autoRedaction.original, true, false);
  }

  function hideAgain() {
    const redactedCapture = firstRedactedRef.current;
    if (!redactedCapture) return;
    setStatus("");
    setRedacted(false);
    present(redactedCapture, true, false);
  }

  function armCrop() {
    if (tool === "crop") {
      setTool(null);
      setCropBox(null);
      return;
    }
    setTool("crop");
    setCropBox({ x: 0, y: 0, width: canvas.width, height: canvas.height });
  }

  function armRedact() {
    setCropBox(null);
    setTool(tool === "redact" ? null : "redact");
  }

  function disarm() {
    setTool(null);
    setCropBox(null);
  }

  function applyCrop() {
    if (
      !cropBox ||
      cropBox.width < 4 ||
      cropBox.height < 4 ||
      (cropBox.x <= 1 && cropBox.y <= 1 && cropBox.width >= canvas.width - 2 && cropBox.height >= canvas.height - 2)
    ) {
      disarm();
      return;
    }
    present(cropCanvas(canvas, cropBox));
  }

  // Every shortcut shown on a button is wired here, so no chip is a promise the UI breaks.
  const keysRef = useRef({ tool, busy, copy, applyCrop, stepHistory, disarm, onClose });
  keysRef.current = { tool, busy, copy, applyCrop, stepHistory, disarm, onClose };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const keys = keysRef.current;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (keys.tool) keys.disarm();
        else keys.onClose();
        return;
      }
      if (event.key === "Enter" && keys.tool === "crop") {
        event.preventDefault();
        event.stopPropagation();
        keys.applyCrop();
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "c" && !keys.tool && !keys.busy) {
        event.preventDefault();
        event.stopPropagation();
        void keys.copy();
        return;
      }
      if (key === "z") {
        event.preventDefault();
        event.stopPropagation();
        keys.stepHistory(event.shiftKey ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  function statusLine(): { tone: string; text: string } {
    if (error) return { tone: "error", text: error };
    if (link) return { tone: "ok", text: link };
    if (status) return { tone: "ok", text: status };
    if (tool === "crop") {
      return cropBox
        ? { tone: "", text: `Keeping ${Math.round(cropBox.width)} × ${Math.round(cropBox.height)} px` }
        : { tone: "", text: "Drag a handle to trim." };
    }
    if (tool === "redact") return { tone: "", text: "Drag over anything that should not leave your screen." };
    if (autoRedaction && !autoActive) {
      return { tone: "error", text: "Automatic redaction is undone: hidden items are visible again." };
    }
    if (redacted && !ocrText) {
      return { tone: "", text: "Redacted: page text is left out. Read text rebuilds it from the image." };
    }
    if (BILLING_ENABLED && kind === "scroll" && plan !== "pro") {
      return {
        tone: "",
        text: `Free stops at ${FREE_SCROLL_FRAMES} screens and adds a watermark · Pro goes to ${PRO_SCROLL_FRAMES}`,
      };
    }
    return {
      tone: "",
      text:
        sliceCount === 1
          ? "Copy the image and paste it into your chat, then copy the text."
          : `This capture is ${sliceCount} images. Copy and paste each in order, then the text.`,
    };
  }

  const line = statusLine();
  const cropping = tool === "crop";
  const stepCount = (slices?.length ?? sliceCount) + 1;
  const livePayload = payloadMarkdown(text, sliceCount, location.href);
  const hiddenTags = autoRedaction ? (autoRedaction.summary.split(": ")[1] ?? "").split(", ").filter(Boolean) : [];
  const hiddenTotal = autoRedaction ? autoRedaction.summary.replace(/^Hid /, "").split(":")[0] : "";

  return (
    <div className="overlay editor">
      <div className="shell">
        <header className="shell-head">
          <span className="brand">
            <LogoMark />
            <span className="wordmark">Emendor</span>
          </span>
          <span className="meta">
            {canvas.width} × {canvas.height} · {sliceCount} {sliceCount === 1 ? "image" : "images"}
          </span>
          <span className="spacer" />
          <span className="source" title={location.href}>
            {location.host + location.pathname}
          </span>
          {BILLING_ENABLED && signedIn ? (
            <span className={plan === "pro" ? "chip pro" : "chip"}>{plan === "pro" ? "Pro" : "Free"}</span>
          ) : null}
          <button type="button" className="icon-btn" aria-label="Close the editor" title="Close (Esc)" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>

        <div className="shell-main">
          <div className="shell-body">
            <div className="canvas-slot" ref={slotRef}>
              {cropping && cropBox ? <CropFrame canvas={canvas} box={cropBox} onChange={setCropBox} /> : null}
            </div>
          </div>

          <aside className="side" aria-label="What you will paste">
            {autoRedaction ? (
              autoActive ? (
                <section className="side-block redaction">
                  <div className="side-title">
                    <ShieldIcon size={16} />
                    {hiddenTotal} hidden
                  </div>
                  <div className="tags">
                    {hiddenTags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={showHidden}>
                    Show them
                  </button>
                </section>
              ) : (
                <section className="side-block redaction exposed">
                  <div className="side-title">
                    <ShieldOffIcon size={16} />
                    Hidden items are visible
                  </div>
                  <p>Anything you copy now includes them.</p>
                  <button type="button" className="link-btn" style={{ alignSelf: "flex-start" }} onClick={hideAgain}>
                    Hide them
                  </button>
                </section>
              )
            ) : null}

            {sliceCount > 1 ? (
              <>
                <div className="side-label">Images</div>
                <div className="slice-strip">
                  {Array.from({ length: slices?.length ?? sliceCount }, (_, index) => (
                    <button
                      key={index}
                      type="button"
                      className={copiedSlice === index ? "slice-btn is-copied" : "slice-btn"}
                      aria-label={`Copy slice ${index + 1}`}
                      onClick={() => void copySlice(index)}
                    >
                      {copiedSlice === index ? <CheckIcon size={12} /> : null}
                      {index + 1}
                    </button>
                  ))}
                </div>
              </>
            ) : null}

            <div className="side-label">
              Text you'll paste
              <span>{ocrText !== null ? "Read by Gemini" : "Markdown"}</span>
            </div>
            <pre className="payload">{livePayload}</pre>
          </aside>
        </div>

        <footer className="shell-foot">
          <div className={cropping ? "seg locked" : "seg"} role="group" aria-label="Editing tool">
            <button type="button" aria-pressed={tool === "crop"} disabled={cropping} onClick={armCrop}>
              <CropIcon />
              Crop
            </button>
            <button type="button" aria-pressed={tool === "redact"} disabled={cropping} onClick={armRedact}>
              <RedactIcon />
              Redact
            </button>
          </div>

          {cropping ? null : (
            <div className="group" role="group" aria-label="History">
              <button
                type="button"
                className="icon-btn strong"
                aria-label="Undo"
                title={UNDO_HINT}
                disabled={!canBack}
                onClick={() => stepHistory(-1)}
              >
                <UndoIcon />
              </button>
              <button
                type="button"
                className="icon-btn strong"
                aria-label="Redo"
                title={REDO_HINT}
                disabled={!canForward}
                onClick={() => stepHistory(1)}
              >
                <RedoIcon />
              </button>
            </div>
          )}

          <p className={`status ${line.tone}`.trim()} aria-live="polite">
            {link ? (
              <a href={link} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
                {link}
              </a>
            ) : (
              line.text
            )}
          </p>

          {cropping ? (
            <>
              <button type="button" className="btn ghost" onClick={disarm}>
                Cancel
                <span className="kbd">Esc</span>
              </button>
              <button type="button" className="btn primary" onClick={applyCrop}>
                Apply crop
                <span className="kbd">⏎</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn ghost"
                disabled={busy}
                aria-pressed={ocrText !== null}
                title="Read the image with your own Gemini key"
                onClick={() => void readText()}
              >
                <ReadTextIcon />
                {ocrText !== null ? "Text read" : "Read text"}
              </button>
              {HOSTING_ENABLED ? (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={busy}
                  onClick={signedIn ? () => void host() : () => void signIn()}
                >
                  {signedIn ? "Magic link" : "Sign in to host"}
                </button>
              ) : null}
              <div className="copy-wrap">
                <span className="steps" aria-hidden="true">
                  {Array.from({ length: stepCount }, (_, index) => (
                    <i key={index} className={index <= copyStep ? "done" : undefined} />
                  ))}
                </span>
                <button
                  type="button"
                  className="btn primary copy"
                  disabled={busy}
                  data-step={copyStep}
                  onClick={() => void copy()}
                >
                  {copyStep >= (slices?.length ?? sliceCount) ? <TextIcon /> : <ImageIcon />}
                  {copyLabel(copyStep, slices?.length ?? sliceCount)}
                  <span className="kbd">{COPY_KEY}</span>
                </button>
              </div>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
