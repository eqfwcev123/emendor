import { fittedWidth, sliceOffsets } from "@emendor/shared";

export type CssRect = { left: number; top: number; width: number; height: number };

export function loadImage(dataUrl: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read the screenshot."));
    image.src = dataUrl;
  });
}

function contextOf(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the capture.");
  return context;
}

export function cropToViewport(
  image: HTMLImageElement,
  rect: CssRect,
  viewport: { width: number; height: number },
) {
  const scaleX = image.naturalWidth / viewport.width;
  const scaleY = image.naturalHeight / viewport.height;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(rect.width * scaleX));
  canvas.height = Math.max(1, Math.round(rect.height * scaleY));
  contextOf(canvas).drawImage(
    image,
    Math.round(rect.left * scaleX),
    Math.round(rect.top * scaleY),
    canvas.width,
    canvas.height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas;
}

type FrameBitmap = HTMLImageElement | HTMLCanvasElement;

function frameWidth(frame: FrameBitmap) {
  return frame instanceof HTMLImageElement ? frame.naturalWidth : frame.width;
}

function frameHeight(frame: FrameBitmap) {
  return frame instanceof HTMLImageElement ? frame.naturalHeight : frame.height;
}

export function stitchFrames(frames: FrameBitmap[], takesCss: number[], frameCss: number[]) {
  const first = frames[0];
  if (!first) throw new Error("The scroll capture was empty.");
  const canvas = document.createElement("canvas");
  canvas.width = frameWidth(first);
  const slices = frames.map((frame, index) => {
    if (index === 0) return { frame, take: frameHeight(frame), sourceY: 0 };
    const cssHeight = frameCss[index] || 1;
    const scale = frameHeight(frame) / cssHeight;
    const wanted = Math.min(takesCss[index] || cssHeight, cssHeight);
    const take = wanted >= cssHeight - 1 ? frameHeight(frame) : Math.max(1, Math.round(wanted * scale));
    return { frame, take, sourceY: Math.max(0, frameHeight(frame) - take) };
  });
  canvas.height = slices.reduce((sum, slice) => sum + slice.take, 0);
  const context = contextOf(canvas);
  let y = 0;
  for (const slice of slices) {
    context.drawImage(
      slice.frame,
      0,
      slice.sourceY,
      frameWidth(slice.frame),
      slice.take,
      0,
      y,
      frameWidth(slice.frame),
      slice.take,
    );
    y += slice.take;
  }
  return canvas;
}

export function fitCanvas(canvas: HTMLCanvasElement) {
  const size = fittedWidth(canvas.width, canvas.height);
  if (size.width === canvas.width && size.height === canvas.height) return canvas;
  const next = document.createElement("canvas");
  next.width = size.width;
  next.height = size.height;
  contextOf(next).drawImage(canvas, 0, 0, next.width, next.height);
  return next;
}

export function burnWatermark(canvas: HTMLCanvasElement) {
  const context = contextOf(canvas);
  const text = "Emendor";
  context.save();
  context.font = '500 14px "JetBrains Mono", ui-monospace, monospace';
  const pad = 8;
  const width = context.measureText(text).width + pad * 2;
  const height = 26;
  const x = Math.max(8, canvas.width - width - 12);
  const y = Math.max(8, canvas.height - height - 12);
  context.fillStyle = "rgba(20, 19, 17, 0.78)";
  context.fillRect(x, y, width, height);
  context.fillStyle = "#F3F0EA";
  context.fillText(text, x + pad, y + 18);
  context.restore();
}

export function cropCanvas(canvas: HTMLCanvasElement, rect: { x: number; y: number; width: number; height: number }) {
  const next = document.createElement("canvas");
  next.width = Math.max(1, Math.round(rect.width));
  next.height = Math.max(1, Math.round(rect.height));
  contextOf(next).drawImage(
    canvas,
    Math.round(rect.x),
    Math.round(rect.y),
    next.width,
    next.height,
    0,
    0,
    next.width,
    next.height,
  );
  return next;
}

export function sliceCanvas(source: HTMLCanvasElement) {
  return sliceOffsets(source.height).map(({ y, height }) => {
    const canvas = document.createElement("canvas");
    canvas.width = source.width;
    canvas.height = height;
    contextOf(canvas).drawImage(source, 0, y, source.width, height, 0, 0, source.width, height);
    return canvas;
  });
}

export function suppressFixed(host: HTMLElement, keep?: HTMLElement) {
  // visibility:hidden alone is not enough: a child that sets visibility:visible
  // stays on screen. opacity:0 hides the whole subtree, and both are set with
  // !important so page styles and animations can't bring the element back.
  const changed = new Map<HTMLElement, { prop: string; value: string; priority: string }[]>();
  const hide = (el: HTMLElement) => {
    if (changed.has(el)) return;
    const props = ["visibility", "opacity", "animation", "transition"];
    changed.set(
      el,
      props.map((prop) => ({ prop, value: el.style.getPropertyValue(prop), priority: el.style.getPropertyPriority(prop) })),
    );
    el.style.setProperty("visibility", "hidden", "important");
    el.style.setProperty("opacity", "0", "important");
    el.style.setProperty("animation", "none", "important");
    el.style.setProperty("transition", "none", "important");
  };
  const scan = () => {
    for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
      if (el === host || host.contains(el)) continue;
      if (keep && (el === keep || el.contains(keep))) continue;
      const position = getComputedStyle(el).position;
      if (position === "fixed" || position === "sticky") hide(el);
    }
  };
  scan();
  return Object.assign(
    () => {
      for (const [el, saved] of changed) {
        for (const item of saved) {
          if (item.value) el.style.setProperty(item.prop, item.value, item.priority);
          else el.style.removeProperty(item.prop);
        }
      }
      changed.clear();
    },
    // Scan again just before the shot: some sites make a header fixed from a
    // scroll listener, after the scroll that brought this screen in.
    { rescan: scan },
  );
}

export function hostOf(node: HTMLElement) {
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? (root.host as HTMLElement) : node;
}

export async function withOverlayHidden<T>(node: HTMLElement, run: () => Promise<T>) {
  const host = hostOf(node);
  const targets = host === node ? [host] : [host, node];
  const previous = targets.map((el) => ({
    value: el.style.getPropertyValue("display"),
    priority: el.style.getPropertyPriority("display"),
  }));
  for (const el of targets) el.style.setProperty("display", "none", "important");
  await nextFrame();
  await nextFrame();
  await delay(120);
  try {
    return await run();
  } finally {
    targets.forEach((el, index) => {
      const prior = previous[index];
      if (prior?.value) el.style.setProperty("display", prior.value, prior.priority);
      else el.style.removeProperty("display");
    });
  }
}

export type Scroller = {
  element: HTMLElement;
  kind: "window" | "element";
};

export function scrollerTop(scroller: Scroller) {
  return scroller.kind === "window" ? window.scrollY : scroller.element.scrollTop;
}

export function scrollerMax(scroller: Scroller) {
  if (scroller.kind === "window") {
    const root = document.scrollingElement || document.documentElement;
    return Math.max(0, root.scrollHeight - window.innerHeight);
  }
  return Math.max(0, scroller.element.scrollHeight - scroller.element.clientHeight);
}

export function scrollerBox(scroller: Scroller): CssRect {
  if (scroller.kind === "window") {
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }
  const rect = scroller.element.getBoundingClientRect();
  const left = Math.max(0, rect.left);
  const top = Math.max(0, rect.top);
  const right = Math.min(window.innerWidth, rect.right);
  const bottom = Math.min(window.innerHeight, rect.bottom);
  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

export function pinScrollBehavior(scroller: Scroller) {
  const nodes = [document.documentElement, document.body, scroller.element].filter(
    (el, index, list): el is HTMLElement => el instanceof HTMLElement && list.indexOf(el) === index,
  );
  const previous = nodes.map((el) => ({
    el,
    value: el.style.getPropertyValue("scroll-behavior"),
    priority: el.style.getPropertyPriority("scroll-behavior"),
  }));
  for (const el of nodes) el.style.setProperty("scroll-behavior", "auto", "important");
  return () => {
    for (const item of previous) {
      if (item.value) item.el.style.setProperty("scroll-behavior", item.value, item.priority);
      else item.el.style.removeProperty("scroll-behavior");
    }
  };
}

function writeScroll(scroller: Scroller, top: number) {
  if (scroller.kind === "window") {
    window.scrollTo({ top, left: window.scrollX, behavior: "instant" });
    return;
  }
  scroller.element.scrollTop = top;
}

export async function scrollScroller(scroller: Scroller, top: number, animate = false) {
  const before = scrollerTop(scroller);
  const goal = Math.max(0, Math.min(scrollerMax(scroller), top));
  const distance = goal - before;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!animate || reduceMotion || Math.abs(distance) < 2) {
    writeScroll(scroller, goal);
    return scrollerTop(scroller) - before;
  }

  const duration = Math.min(560, Math.max(320, Math.abs(distance) * 0.42));
  const started = performance.now();
  await new Promise<void>((resolve) => {
    const frame = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - (1 - progress) ** 3;
      writeScroll(scroller, before + distance * eased);
      if (progress < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  writeScroll(scroller, goal);
  await nextFrame();
  await delay(48);
  return scrollerTop(scroller) - before;
}

function rankScrollers(ignore: HTMLElement) {
  const ranked: { scroller: Scroller; remaining: number; center: boolean }[] = [];
  const root = (document.scrollingElement as HTMLElement | null) || document.documentElement;
  const windowRemaining = Math.max(0, root.scrollHeight - window.innerHeight - window.scrollY);
  if (windowRemaining >= 8) {
    ranked.push({
      scroller: { element: root, kind: "window" },
      remaining: windowRemaining,
      center: true,
    });
  }

  const centerX = window.innerWidth / 2;
  const centerY = window.innerHeight / 2;
  for (const el of document.querySelectorAll<HTMLElement>("body *")) {
    if (el === ignore || ignore.contains(el)) continue;
    const overflow = getComputedStyle(el).overflowY;
    if (overflow !== "auto" && overflow !== "scroll" && overflow !== "overlay") continue;
    const remaining = el.scrollHeight - el.clientHeight - el.scrollTop;
    if (remaining < 24) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 160 || rect.height < 120) continue;
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
    const center = rect.left <= centerX && rect.right >= centerX && rect.top <= centerY && rect.bottom >= centerY;
    ranked.push({ scroller: { element: el, kind: "element" }, remaining, center });
  }

  ranked.sort((a, b) => {
    if (a.center !== b.center) return a.center ? -1 : 1;
    return b.remaining - a.remaining;
  });
  return ranked.map((item) => item.scroller);
}

async function canMove(scroller: Scroller) {
  const top = scrollerTop(scroller);
  const room = scrollerMax(scroller) - top;
  if (room < 8) return false;
  const release = pinScrollBehavior(scroller);
  try {
    const moved = await scrollScroller(scroller, top + Math.min(64, room));
    await scrollScroller(scroller, top);
    return moved >= 8;
  } finally {
    release();
  }
}

export async function chooseScroller(ignore: HTMLElement) {
  const ranked = rankScrollers(ignore);
  if (ranked.length === 0) return null;
  return withOverlayHidden(ignore, async () => {
    for (const candidate of ranked) {
      if (await canMove(candidate)) return candidate;
    }
    return null;
  });
}

export function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

export function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
