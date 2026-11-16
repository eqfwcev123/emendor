import { sliceOffsets, type Plan } from "@emendor/shared";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { copyPayload, payloadMarkdown } from "../lib/clipboard";
import { cropCanvas, sliceCanvas } from "../lib/capture";
import { Handoff } from "./Handoff";

type Tool = "crop" | "redact" | null;
type ImageBox = { x: number; y: number; width: number; height: number };
type Edge = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";

const EDGES: Edge[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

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
    const panel = canvas.closest(".panel");
    panel?.addEventListener("scroll", measure);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      panel?.removeEventListener("scroll", measure);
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
  plan,
  kind,
  signedIn,
  onCanvas,
  onSignedIn,
  onClose,
}: {
  canvas: HTMLCanvasElement;
  markdown: string;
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
  const [handoff, setHandoff] = useState<{ slices: HTMLCanvasElement[]; markdown: string } | null>(null);
  const slices = sliceOffsets(canvas.height).length;

  function present(entry: HTMLCanvasElement, record = true) {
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
    if (historyLock.current) {
      historyLock.current = false;
      return;
    }
    if (historyRef.current.length === 0 || historyRef.current[indexRef.current] !== canvas) {
      historyRef.current = [canvas];
      indexRef.current = 0;
      setHistoryTick((tick) => tick + 1);
    }
  }, [canvas]);

  useEffect(() => {
    const slot = slotRef.current;
    if (!slot) return;
    canvas.style.width = "100%";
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
    const images = sliceCanvas(canvas);
    const text = payloadMarkdown(markdown, images.length, location.href);
    try {
      const result = await copyPayload(text, images[0] ?? null);
      setStatus(result);
      setHandoff({ slices: images, markdown: text });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not copy.");
    }
  }

  async function host() {
    setBusy(true);
    setError("");
    setStatus("");
    const images = sliceCanvas(canvas).map((slice) => ({
      dataUrl: slice.toDataURL("image/png"),
      width: slice.width,
      height: slice.height,
    }));
    const response = await browser.runtime.sendMessage({
      type: "create-magic-link",
      sourceUrl: location.href,
      domMarkdown: markdown,
      slices: images,
    });
    setBusy(false);
    if (!response?.ok) {
      setError(response?.error || "Could not host this capture.");
      return;
    }
    setLink(response.url);
    try {
      await navigator.clipboard.writeText(response.url);
      setStatus("Copied.");
    } catch {
      setStatus(response.url);
    }
  }

  async function signIn() {
    setError("");
    const response = await browser.runtime.sendMessage({ type: "sign-in" });
    if (!response?.ok) setError(response?.error || "Sign-in failed.");
    else {
      const nextPlan: Plan = response.plan === "pro" ? "pro" : "free";
      onSignedIn(nextPlan);
      setStatus(nextPlan === "pro" ? "Signed in. Pro." : "Signed in. Free.");
    }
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

  function applyCrop() {
    if (
      !cropBox ||
      cropBox.width < 4 ||
      cropBox.height < 4 ||
      (cropBox.x <= 1 && cropBox.y <= 1 && cropBox.width >= canvas.width - 2 && cropBox.height >= canvas.height - 2)
    ) {
      setTool(null);
      setCropBox(null);
      return;
    }
    present(cropCanvas(canvas, cropBox));
  }

  return (
    <div className="overlay editor">
      <div className="panel">
        <div className="canvas-slot" ref={slotRef}>
          {tool === "crop" && cropBox ? <CropFrame canvas={canvas} box={cropBox} onChange={setCropBox} /> : null}
        </div>
        <p className="readout">
          {canvas.width} × {canvas.height} · slice 1 of {slices}
        </p>
        {kind === "scroll" && plan !== "pro" ? (
          <p className="note">Free scroll captures stop at 3 viewports and include a watermark.</p>
        ) : null}
        {tool === "crop" ? (
          <p className="note">Drag an edge to trim the whole capture, or drag inside to keep one area. Apply crop confirms it.</p>
        ) : null}
        <div className="row">
          <button
            type="button"
            aria-pressed={tool === "crop"}
            onClick={() => {
              if (tool === "crop") {
                setTool(null);
                setCropBox(null);
                return;
              }
              setTool("crop");
              setCropBox({ x: 0, y: 0, width: canvas.width, height: canvas.height });
            }}
          >
            Crop
          </button>
          <button
            type="button"
            aria-pressed={tool === "redact"}
            onClick={() => {
              setCropBox(null);
              setTool(tool === "redact" ? null : "redact");
            }}
          >
            Redact
          </button>
          <button type="button" className="primary" onClick={copy}>
            Copy
          </button>
          <button type="button" disabled={busy} onClick={host}>
            Magic link
          </button>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
        {tool === "crop" ? (
          <div className="row">
            <button type="button" className="primary" onClick={applyCrop}>
              Apply crop
            </button>
          </div>
        ) : null}
        <div className="row history">
          <button type="button" disabled={!canBack} onClick={() => stepHistory(-1)}>
            Back
          </button>
          <p className="readout">
            {historyIndex + 1} / {historySize}
          </p>
          <button type="button" disabled={!canForward} onClick={() => stepHistory(1)}>
            Forward
          </button>
        </div>
        {!signedIn ? (
          <button type="button" onClick={signIn}>
            Sign in
          </button>
        ) : null}
        {link ? <p className="readout">{link}</p> : null}
        {status ? <p className="note">{status}</p> : null}
        {error ? <p className="error">{error}</p> : null}
        {handoff ? <Handoff slices={handoff.slices} markdown={handoff.markdown} /> : null}
      </div>
    </div>
  );
}
