import { useRef, useState } from "react";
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
          </>
        ) : recording ? null : (
          <div className="shade full" />
        )}
        {!hole && !recording ? <p className="hint">Drag to frame a region</p> : null}
      </div>
      <div
        className={hole ? "toolbar docked" : "toolbar"}
        style={
          hole
            ? { top: Math.min(window.innerHeight - 92, hole.top + hole.height + 12), left: hole.left }
            : undefined
        }
      >
        {hole ? (
          <p className="readout">
            {Math.round(hole.width)} × {Math.round(hole.height)}
          </p>
        ) : null}
        {recording ? (
          <p className="readout">
            {recording.count} / {recording.limit}
          </p>
        ) : null}
        {recording?.note ? <p className="note">{recording.note}</p> : null}
        {error ? <p className="error">{error}</p> : null}
        <div className="row">
          {recording ? (
            <>
              <button
                type="button"
                className="primary"
                disabled={recording.busy || recording.count < 1 || recording.count >= recording.limit || recording.atEnd}
                onClick={onScrollDown}
              >
                Scroll down
              </button>
              <button type="button" disabled={recording.busy || recording.count < 1} onClick={onScrollDone}>
                Done
              </button>
              <button type="button" disabled={recording.busy} onClick={onCancel}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" className="primary" onClick={onClose}>
                Close
              </button>
              <button type="button" onClick={onScroll}>
                Scroll
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
