import { useEffect, useRef, useState } from "react";
import type { CssRect } from "../lib/capture";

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
  onRegion: (rect: CssRect) => void;
  onScroll: () => void;
  onScrollDown: () => void;
  onScrollDone: () => void;
  onCancel: () => void;
  onClose: () => void;
};

function CloseIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
      <path d="M2 2 L13 13 M13 2 L2 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ScrollIcon() {
  return (
    <svg width="14" height="15" viewBox="0 0 14 15" fill="none" aria-hidden="true">
      <path
        d="M7 1 V11 M3.2 7.4 L7 11.2 L10.8 7.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M1.5 13.5 H12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function SnipOverlay({
  recording,
  error,
  onRegion,
  onScroll,
  onScrollDown,
  onScrollDone,
  onCancel,
  onClose,
}: SnipOverlayProps) {
  const draftRef = useRef<CssRect | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<CssRect | null>(null);

  function update(rect: CssRect | null) {
    draftRef.current = rect;
    setDraft(rect);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    origin.current = { x: event.clientX, y: event.clientY };
    update({ left: event.clientX, top: event.clientY, width: 0, height: 0 });
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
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

  function onPointerUp() {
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
  const keysRef = useRef({ recording, canAdd, canFinish, onScroll, onScrollDown, onScrollDone });
  keysRef.current = { recording, canAdd, canFinish, onScroll, onScrollDown, onScrollDone };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const keys = keysRef.current;
      if (!keys.recording) {
        if (event.key.toLowerCase() !== "s") return;
        event.preventDefault();
        event.stopPropagation();
        keys.onScroll();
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
      >
        {hole ? (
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
              {Math.round(hole.width)} × {Math.round(hole.height)}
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
          <span className="wordmark">Emendor</span>
          <span className="divider" />
          <p className={error ? "status error" : "status"} style={{ margin: 0, minHeight: 0 }} aria-live="polite">
            {error || "Drag to frame a region"}
          </p>
          <span className="divider" />
          <button type="button" className="btn ghost" onClick={onScroll}>
            <ScrollIcon />
            Capture a scrolling page
            <span className="kbd">S</span>
          </button>
          <button type="button" className="icon-btn" aria-label="Cancel the capture" title="Cancel (Esc)" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  );
}
