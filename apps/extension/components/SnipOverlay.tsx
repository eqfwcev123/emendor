import type React from "react";
import { useEffect, useRef, useState } from "react";
import { hostOf, type CssRect } from "../lib/capture";
import type { SelectMode } from "../lib/settings";
import { BoxIcon, CircleIcon, CloseIcon, ElementIcon, LogoMark, ScrollPageIcon, ShieldIcon } from "./icons";

type ScrollSession = {
  count: number;
  limit: number;
  busy: boolean;
  atEnd: boolean;
  note: string;
};

type SnipOverlayProps = {
  recording: ScrollSession | null;
  error: string;
  /** Whether automatic redaction will run on this capture. */
  autoRedact: boolean;
  mode: SelectMode;
  onMode: (mode: SelectMode) => void;
  onRegion: (rect: CssRect) => void;
  onElement: (element: Element) => void;
  onScroll: () => void;
  onScrollDown: () => void;
  onScrollDone: () => void;
  onCancel: () => void;
  onClose: () => void;
};

const MODES: { mode: SelectMode; label: string; key: string; hint: string; Icon: () => React.ReactElement }[] = [
  { mode: "box", label: "Box", key: "B", hint: "Drag to frame a region", Icon: BoxIcon },
  { mode: "circle", label: "Circle", key: "C", hint: "Circle what the AI should see", Icon: CircleIcon },
  { mode: "element", label: "Element", key: "E", hint: "Click any part of the page · ↑ ↓ wider or narrower", Icon: ElementIcon },
];

const CIRCLE_PAD = 10;

function circleBounds(points: { x: number; y: number }[]): CssRect | null {
  if (points.length < 3) return null;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = Math.max(0, Math.min(...xs) - CIRCLE_PAD);
  const top = Math.max(0, Math.min(...ys) - CIRCLE_PAD);
  const right = Math.min(window.innerWidth, Math.max(...xs) + CIRCLE_PAD);
  const bottom = Math.min(window.innerHeight, Math.max(...ys) + CIRCLE_PAD);
  return { left, top, width: right - left, height: bottom - top };
}

function describeElement(element: Element) {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : "";
  const className = typeof element.className === "string" ? element.className.trim().split(/\s+/)[0] : "";
  return `${tag}${id}${!id && className ? `.${className}` : ""}`;
}

export function SnipOverlay({
  recording,
  error,
  autoRedact,
  mode,
  onMode,
  onRegion,
  onElement,
  onScroll,
  onScrollDown,
  onScrollDone,
  onCancel,
  onClose,
}: SnipOverlayProps) {
  const draftRef = useRef<CssRect | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<CssRect | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<{ x: number; y: number }[]>([]);
  const [path, setPath] = useState<{ x: number; y: number }[]>([]);
  // Element mode: the element under the pointer, and the trail ↑ walked up from it.
  const [picked, setPicked] = useState<Element | null>(null);
  const trailRef = useRef<Element[]>([]);
  const [, setLayoutTick] = useState(0);

  function update(rect: CssRect | null) {
    draftRef.current = rect;
    setDraft(rect);
  }

  useEffect(() => {
    update(null);
    pathRef.current = [];
    setPath([]);
    setPicked(null);
    trailRef.current = [];
  }, [mode]);

  // Keep the element highlight on the element if the page scrolls or resizes.
  useEffect(() => {
    if (mode !== "element") return;
    const bump = () => setLayoutTick((tick) => tick + 1);
    window.addEventListener("scroll", bump, true);
    window.addEventListener("resize", bump);
    return () => {
      window.removeEventListener("scroll", bump, true);
      window.removeEventListener("resize", bump);
    };
  }, [mode]);

  function elementAt(x: number, y: number) {
    const stage = stageRef.current;
    const host = stage ? hostOf(stage) : null;
    return (
      document
        .elementsFromPoint(x, y)
        .find(
          (element) =>
            element !== host &&
            !(host && host.contains(element)) &&
            element !== document.documentElement &&
            element !== document.body,
        ) ?? null
    );
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    if (mode === "element") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (mode === "circle") {
      pathRef.current = [{ x: event.clientX, y: event.clientY }];
      setPath(pathRef.current);
      return;
    }
    origin.current = { x: event.clientX, y: event.clientY };
    update({ left: event.clientX, top: event.clientY, width: 0, height: 0 });
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (mode === "element") {
      const element = elementAt(event.clientX, event.clientY);
      const base = trailRef.current[0] ?? picked;
      if (element && element !== base) {
        trailRef.current = [];
        setPicked(element);
      }
      return;
    }
    if (mode === "circle") {
      const points = pathRef.current;
      const last = points[points.length - 1];
      if (!last) return;
      if (Math.hypot(event.clientX - last.x, event.clientY - last.y) < 3) return;
      pathRef.current = [...points, { x: event.clientX, y: event.clientY }];
      setPath(pathRef.current);
      return;
    }
    if (!origin.current) return;
    const left = Math.min(origin.current.x, event.clientX);
    const top = Math.min(origin.current.y, event.clientY);
    update({
      left,
      top,
      width: Math.abs(event.clientX - origin.current.x),
      height: Math.abs(event.clientY - origin.current.y),
    });
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (mode === "element") {
      if ((event.target as HTMLElement).closest("button")) return;
      const element = picked ?? elementAt(event.clientX, event.clientY);
      if (element) onElement(element);
      return;
    }
    if (mode === "circle") {
      const rect = circleBounds(pathRef.current);
      pathRef.current = [];
      setPath([]);
      if (!rect || rect.width < 16 || rect.height < 16) return;
      onRegion(rect);
      return;
    }
    const rect = draftRef.current;
    origin.current = null;
    if (!rect || rect.width < 12 || rect.height < 12) return;
    onRegion(rect);
  }

  const hole = draft && draft.width > 2 && draft.height > 2 ? draft : null;

  const atLimit = recording ? recording.count >= recording.limit : false;
  const canAdd = recording ? !recording.busy && recording.count >= 1 && !atLimit && !recording.atEnd : false;
  const canFinish = recording ? !recording.busy && recording.count >= 1 : false;

  // Enter always fires whichever action the bar is showing as primary.
  function widen() {
    if (!picked) return;
    const parent = picked.parentElement;
    if (!parent || parent === document.body || parent === document.documentElement) return;
    trailRef.current = [...trailRef.current, picked];
    setPicked(parent);
  }

  function narrow() {
    const trail = trailRef.current;
    const previous = trail[trail.length - 1];
    if (!previous) return;
    trailRef.current = trail.slice(0, -1);
    setPicked(previous);
  }

  const keysRef = useRef({ recording, canAdd, canFinish, onScroll, onScrollDown, onScrollDone, mode, onMode, picked, onElement, widen, narrow });
  keysRef.current = { recording, canAdd, canFinish, onScroll, onScrollDown, onScrollDone, mode, onMode, picked, onElement, widen, narrow };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const keys = keysRef.current;
      if (!keys.recording) {
        const key = event.key.toLowerCase();
        const chosen = MODES.find((item) => item.key.toLowerCase() === key);
        if (key === "s") {
          event.preventDefault();
          event.stopPropagation();
          keys.onScroll();
        } else if (chosen) {
          event.preventDefault();
          event.stopPropagation();
          keys.onMode(chosen.mode);
        } else if (keys.mode === "element" && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
          event.preventDefault();
          event.stopPropagation();
          if (event.key === "ArrowUp") keys.widen();
          else keys.narrow();
        } else if (keys.mode === "element" && event.key === "Enter" && keys.picked) {
          event.preventDefault();
          event.stopPropagation();
          keys.onElement(keys.picked);
        }
        return;
      }
      if (event.key !== "Enter") return;
      event.preventDefault();
      event.stopPropagation();
      if (keys.canAdd) keys.onScrollDown();
      else if (keys.canFinish) keys.onScrollDone();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const addButton = (
    <button
      type="button"
      key="add"
      className={canAdd ? "btn primary" : "btn ghost"}
      disabled={!canAdd}
      onClick={onScrollDown}
    >
      Add next screen
      {canAdd ? <span className="kbd">⏎</span> : null}
    </button>
  );

  const finishButton = (
    <button
      type="button"
      key="finish"
      className={canAdd ? "btn ghost" : "btn primary"}
      disabled={!canFinish}
      onClick={onScrollDone}
    >
      {recording ? `Stitch ${recording.count} ${recording.count === 1 ? "screen" : "screens"}` : "Stitch"}
      {!canAdd ? <span className="kbd">⏎</span> : null}
    </button>
  );

  return (
    <div className={recording ? "overlay capturing" : "overlay"}>
      <div
        className="stage"
        onPointerDown={recording ? undefined : onPointerDown}
        onPointerMove={recording ? undefined : onPointerMove}
        onPointerUp={recording ? undefined : onPointerUp}
        ref={stageRef}
        data-mode={mode}
      >
        {!recording && mode === "element" ? (
          <ElementHighlight element={picked} />
        ) : !recording && mode === "circle" && path.length > 1 ? (
          <>
            <div className="shade full" />
            <svg className="lasso" width="100%" height="100%" aria-hidden="true">
              <path d={`M ${path.map((point) => `${point.x} ${point.y}`).join(" L ")}`} />
            </svg>
          </>
        ) : hole ? (
          <>
            <div className="shade" style={{ left: 0, top: 0, right: 0, height: hole.top }} />
            <div className="shade" style={{ left: 0, top: hole.top, width: hole.left, height: hole.height }} />
            <div
              className="shade"
              style={{ left: hole.left + hole.width, top: hole.top, right: 0, height: hole.height }}
            />
            <div className="shade" style={{ left: 0, top: hole.top + hole.height, right: 0, bottom: 0 }} />
            <div className="hole" style={{ left: hole.left, top: hole.top, width: hole.width, height: hole.height }}>
              <span className="corner tl" />
              <span className="corner tr" />
              <span className="corner bl" />
              <span className="corner br" />
            </div>
            <div
              className="size-chip"
              style={{
                left: Math.max(8, Math.min(window.innerWidth - 210, hole.left)),
                top: Math.max(8, Math.min(window.innerHeight - 36, hole.top + hole.height + 8)),
              }}
            >
              <b>
                {Math.round(hole.width)} × {Math.round(hole.height)}
              </b>
              <span>release to capture</span>
            </div>
          </>
        ) : recording ? null : (
          <div className="shade full" />
        )}
      </div>

      {recording ? (
        <>
          <div className="rec-frame" />
          <p className="rec-badge">
            <span className="rec-dot" />
            Recording
          </p>
        </>
      ) : null}

      {recording ? (
        <div className="toolbar recording">
          <div className="rec-head">
            <strong>
              Screen {recording.count} of {recording.limit}
            </strong>
            <span className="progress" aria-hidden="true">
              {Array.from({ length: recording.limit }, (_, index) => (
                <i key={index} className={index < recording.count ? "on" : undefined} />
              ))}
            </span>
          </div>

          <div className="bar">
            <button type="button" className="btn quiet" disabled={recording.busy} onClick={onCancel}>
              Cancel
            </button>
            <span className="spacer" />
            {canAdd ? [finishButton, addButton] : [addButton, finishButton]}
          </div>

          <p className={error ? "status error" : "status"} aria-live="polite">
            {error || recording.note}
          </p>
        </div>
      ) : (
        <div className="toolbar">
          <span className="brand">
            <LogoMark />
            <span className="wordmark">Emendor</span>
          </span>
          <div className="seg modes" role="group" aria-label="Selection mode">
            {MODES.map((item) => (
              <button
                key={item.mode}
                type="button"
                aria-pressed={mode === item.mode}
                title={`${item.label} (${item.key})`}
                onClick={() => onMode(item.mode)}
              >
                <item.Icon />
                {item.label}
                <span className="kbd">{item.key}</span>
              </button>
            ))}
          </div>
          <p className={error ? "status error" : "status"} style={{ margin: 0, minHeight: 0 }} aria-live="polite">
            {error || MODES.find((item) => item.mode === mode)?.hint}
          </p>
          <span className="divider" />
          <button type="button" className="btn ghost" aria-label="Capture a scrolling page" onClick={onScroll}>
            <ScrollPageIcon />
            <span className="label-long">Scrolling page</span>
            <span className="label-short">Scroll</span>
            <span className="kbd">S</span>
          </button>
          <span
            className={autoRedact ? "pill" : "pill off"}
            title={
              autoRedact
                ? "Emails, phone numbers, card numbers and keys are blacked out automatically. Turn this off in the Emendor popup."
                : "Automatic redaction is off. Turn it on in the Emendor popup."
            }
          >
            <ShieldIcon />
            <span className="pill-label">{autoRedact ? "Hiding secrets" : "Not hiding secrets"}</span>
          </span>
          <button type="button" className="icon-btn" aria-label="Cancel the capture" title="Cancel (Esc)" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  );
}

function ElementHighlight({ element }: { element: Element | null }) {
  if (!element || !element.isConnected) return <div className="shade full" />;
  const rect = element.getBoundingClientRect();
  const left = Math.max(0, rect.left);
  const top = Math.max(0, rect.top);
  const right = Math.min(window.innerWidth, rect.right);
  const bottom = Math.min(window.innerHeight, rect.bottom);
  if (right <= left || bottom <= top) return <div className="shade full" />;
  const width = right - left;
  const height = bottom - top;
  return (
    <>
      <div className="shade" style={{ left: 0, top: 0, right: 0, height: top }} />
      <div className="shade" style={{ left: 0, top, width: left, height }} />
      <div className="shade" style={{ left: right, top, right: 0, height }} />
      <div className="shade" style={{ left: 0, top: bottom, right: 0, bottom: 0 }} />
      <div className="hole picked" style={{ left, top, width, height }} />
      <div
        className="size-chip"
        style={{
          left: Math.max(8, Math.min(window.innerWidth - 420, left)),
          top: top > 40 ? top - 34 : Math.min(window.innerHeight - 36, bottom + 8),
        }}
      >
        <b>{describeElement(element)}</b>
        <span>
          {Math.round(rect.width)} × {Math.round(rect.height)} · ↑ wider · ↓ narrower · click to capture
        </span>
      </div>
    </>
  );
}
