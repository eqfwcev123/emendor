import { scrollFrameLimit, shouldWatermark, type Plan } from "@emendor/shared";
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
import { extractRegionMarkdown } from "../lib/dom-extract";
import { Editor } from "./Editor";
import { SnipOverlay } from "./SnipOverlay";

type ScrollRun = {
  scroller: Scroller;
  start: number;
  releaseScroll: () => void;
  restoreFixed: () => void;
  frames: Array<HTMLImageElement | HTMLCanvasElement>;
  takes: number[];
  frameCss: number[];
  texts: string[];
  count: number;
  limit: number;
};

type Phase =
  | { name: "region" }
  | { name: "scroll"; count: number; limit: number; busy: boolean; atEnd: boolean; note: string }
  | { name: "edit"; canvas: HTMLCanvasElement; markdown: string; kind: "region" | "scroll" };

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
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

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

  async function onRegion(rect: CssRect) {
    setError("");
    try {
      const image = await loadImage(await captureShot());
      let canvas = cropToViewport(image, rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      canvas = fitCanvas(canvas);
      const markdown = extractRegionMarkdown({
        left: rect.left,
        top: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
      });
      setPhase({ name: "edit", canvas, markdown, kind: "region" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not capture this region.");
    }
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
      : () => {};
    try {
      const image = await loadImage(await captureShot());
      const frame =
        scroller.kind === "window"
          ? image
          : cropToViewport(image, box, { width: window.innerWidth, height: window.innerHeight });
      return { frame, text, height: box.height };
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
      let canvas = stitchFrames(run.frames, run.takes, run.frameCss);
      canvas = fitCanvas(canvas);
      if (shouldWatermark(plan, "scroll")) burnWatermark(canvas);
      const markdown = [...new Set(run.texts.map((text) => text.trim()).filter(Boolean))].join("\n\n");
      await releaseRun();
      setPhase({
        name: "edit",
        canvas,
        markdown: markdown || "This region has no readable text. The image slices carry it.",
        kind: "scroll",
      });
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
          onRegion={onRegion}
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
