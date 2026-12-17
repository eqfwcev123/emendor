import {
  describeRedactions,
  redactText,
  scrollFrameLimit,
  shouldWatermark,
  type Plan,
  type RedactionCounts,
} from "@emendor/shared";
import { useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import {
  burnWatermark,
  chooseScroller,
  cropToViewport,
  fitCanvas,
  loadImage,
  pinScrollBehavior,
  scrollerBox,
  scrollerMax,
  scrollerTop,
  scrollScroller,
  stitchFrames,
  suppressFixed,
  withOverlayHidden,
  type CssRect,
  type Scroller,
} from "../lib/capture";
import { copyCanvas, findSensitiveBoxes, paintBoxes } from "../lib/auto-redact";
import { extractRegionMarkdown } from "../lib/dom-extract";
import { getAutoRedact, getSelectMode, setSelectMode, type SelectMode } from "../lib/settings";
import { Editor, type AutoRedaction } from "./Editor";
import { SnipOverlay } from "./SnipOverlay";

type ScrollRun = {
  scroller: Scroller;
  start: number;
  releaseScroll: () => void;
  restoreFixed: () => void;
  frames: Array<HTMLImageElement | HTMLCanvasElement>;
  /** The same frames with sensitive text blacked out (same object when none was found). */
  redactedFrames: Array<HTMLImageElement | HTMLCanvasElement>;
  frameCounts: RedactionCounts[];
  takes: number[];
  frameCss: number[];
  texts: string[];
  count: number;
  limit: number;
};

type Phase =
  | { name: "region" }
  | { name: "scroll"; count: number; limit: number; busy: boolean; atEnd: boolean; note: string }
  | {
      name: "edit";
      canvas: HTMLCanvasElement;
      markdown: string;
      kind: "region" | "scroll";
      autoRedaction: AutoRedaction | null;
    };

/** Per kind, the larger of the two counts: the image and the text see the same items. */
function maxCounts(...all: RedactionCounts[]): RedactionCounts {
  const out: RedactionCounts = {};
  for (const counts of all) {
    for (const [kind, value] of Object.entries(counts) as [keyof RedactionCounts, number][]) {
      out[kind] = Math.max(out[kind] ?? 0, value);
    }
  }
  return out;
}

function clipToViewport(rect: DOMRect): CssRect | null {
  const left = Math.max(0, rect.left);
  const top = Math.max(0, rect.top);
  const right = Math.min(window.innerWidth, rect.right);
  const bottom = Math.min(window.innerHeight, rect.bottom);
  if (right - left < 4 || bottom - top < 4) return null;
  return { left, top, width: right - left, height: bottom - top };
}

async function requestCapture() {
  const response = await browser.runtime.sendMessage({ type: "capture-viewport" });
  if (!response?.ok || typeof response.dataUrl !== "string") {
    throw new Error(response?.error || "Could not capture this tab.");
  }
  return response.dataUrl as string;
}

function oneViewport(scroller: Scroller) {
  return Math.min(window.innerHeight, scrollerBox(scroller).height);
}

function scrollNote(count: number, limit: number, atEnd: boolean, plan: Plan) {
  if (count >= limit) {
    return plan === "pro" ? `Pro stops at ${limit} screens.` : `Free stops at ${limit} screens.`;
  }
  if (atEnd) return "End of the page.";
  return "Scroll down adds the next screen.";
}

export function App({ onClose }: { onClose: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<ScrollRun | null>(null);
  const busyRef = useRef(false);
  const [plan, setPlan] = useState<Plan>("free");
  const [signedIn, setSignedIn] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: "region" });
  const [error, setError] = useState("");
  const [autoRedact, setAutoRedact] = useState(true);
  const [mode, setMode] = useState<SelectMode>("box");
  const modeChosenRef = useRef(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    void getAutoRedact().then(setAutoRedact).catch(() => setAutoRedact(true));
    // The saved mode loads asynchronously; a choice made before it arrives wins.
    void getSelectMode()
      .then((saved) => {
        if (!modeChosenRef.current) setMode(saved);
      })
      .catch(() => {});
  }, []);

  function changeMode(next: SelectMode) {
    modeChosenRef.current = true;
    setMode(next);
    void setSelectMode(next).catch(() => {});
  }

  useEffect(() => {
    void browser.runtime.sendMessage({ type: "session-state" }).then((response) => {
      if (response?.plan === "pro" || response?.plan === "free") setPlan(response.plan);
      setSignedIn(Boolean(response?.signedIn));
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || busyRef.current) return;
      // The editor owns Escape while it is open: it cancels an armed tool first.
      if (phaseRef.current.name === "edit") return;
      if (runRef.current) {
        void cancelScroll().then(() => onClose());
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  async function captureShot() {
    const node = rootRef.current;
    if (!node) throw new Error("The frame is not ready.");
    return withOverlayHidden(node, requestCapture);
  }

  async function onRegion(rect: CssRect, within?: Element | null) {
    setError("");
    try {
      // Found before the shot, while the page is laid out exactly as captured.
      const found = autoRedact ? findSensitiveBoxes(rect, hostElement()) : null;
      const image = await loadImage(await captureShot());
      const raw = cropToViewport(image, rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      const rawMarkdown = extractRegionMarkdown(
        {
          left: rect.left,
          top: rect.top,
          right: rect.left + rect.width,
          bottom: rect.top + rect.height,
        },
        within,
      );

      let canvas = raw;
      let markdown = rawMarkdown;
      let autoRedaction: AutoRedaction | null = null;
      if (found) {
        const text = redactText(rawMarkdown);
        const summary = describeRedactions(maxCounts(found.counts, text.counts));
        if (summary) {
          canvas = paintBoxes(copyCanvas(raw), found.boxes, rect);
          markdown = text.text;
          autoRedaction = { original: fitCanvas(raw), rawMarkdown, summary };
        }
      }
      setPhase({ name: "edit", canvas: fitCanvas(canvas), markdown, kind: "region", autoRedaction });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not capture this region.");
    }
  }

  function onElement(element: Element) {
    const rect = clipToViewport(element.getBoundingClientRect());
    if (!rect) {
      setError("That element is not on screen.");
      return;
    }
    void onRegion(rect, element);
  }

  function hostElement() {
    const node = rootRef.current;
    if (!node) return null;
    const host = node.getRootNode();
    return host instanceof ShadowRoot ? (host.host as HTMLElement) : node;
  }

  async function takeFrame(scroller: Scroller) {
    const host = hostElement();
    const box = scrollerBox(scroller);
    const text = extractRegionMarkdown({
      left: box.left,
      top: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
    });
    const restoreFixed = host
      ? suppressFixed(host, scroller.kind === "element" ? scroller.element : undefined)
      : Object.assign(() => {}, { rescan: () => {} });
    try {
      await new Promise((resolve) => setTimeout(resolve, 80));
      restoreFixed.rescan();
      // After fixed headers are hidden, so text under them is not counted.
      const found = autoRedact ? findSensitiveBoxes(box, host) : null;
      const image = await loadImage(await captureShot());
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const frame = scroller.kind === "window" ? image : cropToViewport(image, box, viewport);
      const redactedFrame =
        found && found.boxes.length > 0 ? paintBoxes(cropToViewport(image, box, viewport), found.boxes, box) : frame;
      return { frame, redactedFrame, counts: found?.counts ?? {}, text, height: box.height };
    } finally {
      restoreFixed();
    }
  }

  function showScroll(run: ScrollRun, atEnd: boolean, busy: boolean, note?: string) {
    setPhase({
      name: "scroll",
      count: run.count,
      limit: run.limit,
      busy,
      atEnd,
      note: note ?? (busy ? "Capturing this screen." : scrollNote(run.count, run.limit, atEnd, plan)),
    });
  }

  async function releaseRun() {
    const run = runRef.current;
    runRef.current = null;
    if (!run) return;
    run.restoreFixed();
    try {
      await scrollScroller(run.scroller, run.start);
    } finally {
      run.releaseScroll();
    }
  }

  async function onScroll() {
    if (busyRef.current || runRef.current) return;
    const host = hostElement();
    if (!host) return;
    const limit = scrollFrameLimit(plan);
    busyRef.current = true;
    setError("");
    setPhase({
      name: "scroll",
      count: 0,
      limit,
      busy: true,
      atEnd: false,
      note: "Capturing this screen.",
    });
    let releaseScroll = () => {};
    try {
      const scroller = await chooseScroller(host);
      if (!scroller) {
        setPhase({ name: "region" });
        setError("This page has nowhere left to scroll.");
        return;
      }
      releaseScroll = pinScrollBehavior(scroller);
      const start = scrollerTop(scroller);
      const shot = await takeFrame(scroller);
      const run: ScrollRun = {
        scroller,
        start,
        releaseScroll,
        restoreFixed: () => {},
        frames: [shot.frame],
        redactedFrames: [shot.redactedFrame],
        frameCounts: [shot.counts],
        takes: [shot.height],
        frameCss: [shot.height],
        texts: [shot.text],
        count: 1,
        limit,
      };
      releaseScroll = () => {};
      runRef.current = run;
      showScroll(run, scrollerTop(scroller) >= scrollerMax(scroller) - 2, false);
    } catch (cause) {
      if (runRef.current) await releaseRun();
      else releaseScroll();
      setPhase({ name: "region" });
      setError(cause instanceof Error ? cause.message : "Could not capture this screen.");
    } finally {
      busyRef.current = false;
    }
  }

  async function onScrollDown() {
    const run = runRef.current;
    if (!run || busyRef.current || run.count >= run.limit) return;
    if (scrollerTop(run.scroller) >= scrollerMax(run.scroller) - 2) {
      showScroll(run, true, false);
      return;
    }
    busyRef.current = true;
    showScroll(run, false, true, "Scrolling to the next screen.");
    setError("");
    try {
      const step = oneViewport(run.scroller);
      const before = scrollerTop(run.scroller);
      const goal = Math.min(scrollerMax(run.scroller), before + step);
      const moved = await scrollScroller(run.scroller, goal, true);
      showScroll(run, false, true, "Capturing this screen.");
      if (moved < 8) {
        showScroll(run, true, false);
        return;
      }
      let shot: Awaited<ReturnType<typeof takeFrame>>;
      try {
        shot = await takeFrame(run.scroller);
      } catch (cause) {
        await scrollScroller(run.scroller, before);
        throw cause;
      }
      const atBottom = goal >= scrollerMax(run.scroller) - 2;
      const overlap = Math.max(0, Math.round(shot.height - (goal - before)));
      run.frames.push(shot.frame);
      run.redactedFrames.push(shot.redactedFrame);
      run.frameCounts.push(shot.counts);
      run.frameCss.push(shot.height);
      run.takes.push(atBottom && overlap > 2 ? overlap : shot.height);
      run.texts.push(shot.text);
      run.count += 1;
      showScroll(run, run.count >= run.limit || atBottom, false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not capture the next screen.");
      showScroll(run, false, false);
    } finally {
      busyRef.current = false;
    }
  }

  async function onScrollDone() {
    const run = runRef.current;
    if (!run || busyRef.current || run.count < 1) return;
    busyRef.current = true;
    try {
      const stitch = (frames: ScrollRun["frames"]) => {
        const canvas = fitCanvas(stitchFrames(frames, run.takes, run.frameCss));
        if (shouldWatermark(plan, "scroll")) burnWatermark(canvas);
        return canvas;
      };
      const joined = [...new Set(run.texts.map((text) => text.trim()).filter(Boolean))].join("\n\n");
      const rawMarkdown = joined || "This region has no readable text. The image slices carry it.";
      const raw = stitch(run.frames);

      let canvas = raw;
      let markdown = rawMarkdown;
      let autoRedaction: AutoRedaction | null = null;
      if (autoRedact) {
        const text = redactText(rawMarkdown);
        const summary = describeRedactions(maxCounts(text.counts, ...run.frameCounts));
        if (summary) {
          const boxed = run.redactedFrames.some((frame, index) => frame !== run.frames[index]);
          canvas = boxed ? stitch(run.redactedFrames) : copyCanvas(raw);
          markdown = text.text;
          autoRedaction = { original: raw, rawMarkdown, summary };
        }
      }
      await releaseRun();
      setPhase({ name: "edit", canvas, markdown, kind: "scroll", autoRedaction });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not assemble the scroll.");
    } finally {
      busyRef.current = false;
    }
  }

  async function cancelScroll() {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await releaseRun();
      setPhase({ name: "region" });
    } finally {
      busyRef.current = false;
    }
  }

  async function closeOverlay() {
    if (busyRef.current) return;
    if (runRef.current) await cancelScroll();
    onClose();
  }

  return (
    <div ref={rootRef}>
      {phase.name === "edit" ? (
        <Editor
          canvas={phase.canvas}
          markdown={phase.markdown}
          autoRedaction={phase.autoRedaction}
          plan={plan}
          kind={phase.kind}
          signedIn={signedIn}
          onCanvas={(canvas) => setPhase({ ...phase, canvas })}
          onSignedIn={(nextPlan) => {
            setPlan(nextPlan);
            setSignedIn(true);
          }}
          onClose={closeOverlay}
        />
      ) : (
        <SnipOverlay
          recording={phase.name === "scroll" ? phase : null}
          error={error}
          autoRedact={autoRedact}
          mode={mode}
          onMode={changeMode}
          onRegion={(rect) => void onRegion(rect)}
          onElement={onElement}
          onScroll={() => void onScroll()}
          onScrollDown={() => void onScrollDown()}
          onScrollDone={() => void onScrollDone()}
          onCancel={() => void cancelScroll()}
          onClose={() => void closeOverlay()}
        />
      )}
    </div>
  );
}
