import { findSensitive, type RedactionCounts, type SensitiveKind } from "@emendor/shared";
import type { CssRect } from "./capture";

export type SensitiveBox = CssRect & { kind: SensitiveKind };

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA", "OPTION"]);
const VALUE_INPUTS = new Set(["text", "email", "tel", "url", "search", ""]);
const PAD = 2;

function intersect(a: CssRect, b: { left: number; top: number; width: number; height: number }): CssRect | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const right = Math.min(a.left + a.width, b.left + b.width);
  const bottom = Math.min(a.top + a.height, b.top + b.height);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function shown(element: Element) {
  const style = getComputedStyle(element);
  return style.visibility === "visible" && style.display !== "none" && Number(style.opacity) > 0;
}

/**
 * Finds sensitive text that is visible inside `area` (viewport CSS pixels) and
 * returns a box for each on-screen piece of it. Text inside `ignore` (the
 * Emendor overlay) is skipped.
 */
export function findSensitiveBoxes(area: CssRect, ignore?: Element | null) {
  const boxes: SensitiveBox[] = [];
  const counts: RedactionCounts = {};
  const tally = (kind: SensitiveKind) => {
    counts[kind] = (counts[kind] ?? 0) + 1;
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
      if (ignore && (ignore === parent || ignore.contains(parent))) return NodeFilter.FILTER_REJECT;
      if (!node.nodeValue || node.nodeValue.trim().length < 5) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const range = document.createRange();
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement!;
    if (!intersect(area, parent.getBoundingClientRect())) continue;
    const matches = findSensitive(node.nodeValue ?? "");
    if (matches.length === 0 || !shown(parent)) continue;
    for (const match of matches) {
      range.setStart(node, match.start);
      range.setEnd(node, match.end);
      let visible = false;
      for (const rect of range.getClientRects()) {
        if (rect.width === 0 || rect.height === 0) continue;
        const padded = { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
        const clipped = intersect(area, padded);
        if (!clipped) continue;
        boxes.push({ ...clipped, kind: match.kind });
        visible = true;
      }
      if (visible) tally(match.kind);
    }
  }
  range.detach();

  // Field values are not text nodes, and settings pages often show keys in
  // read-only inputs. The caret position is unknown, so the whole field goes.
  for (const field of document.querySelectorAll<HTMLInputElement>("input")) {
    if (!VALUE_INPUTS.has(field.type) || !field.value || (ignore && ignore.contains(field))) continue;
    const [match] = findSensitive(field.value);
    if (!match) continue;
    const clipped = intersect(area, field.getBoundingClientRect());
    if (!clipped || !shown(field)) continue;
    boxes.push({ ...clipped, kind: match.kind });
    tally(match.kind);
  }

  return { boxes, counts };
}

/** Draws the boxes onto a canvas that shows exactly `area`. */
export function paintBoxes(canvas: HTMLCanvasElement, boxes: CssRect[], area: CssRect) {
  const context = canvas.getContext("2d");
  if (!context || boxes.length === 0) return canvas;
  const scaleX = canvas.width / area.width;
  const scaleY = canvas.height / area.height;
  context.save();
  context.fillStyle = "#141311";
  for (const box of boxes) {
    context.fillRect(
      Math.floor((box.left - area.left) * scaleX),
      Math.floor((box.top - area.top) * scaleY),
      Math.ceil(box.width * scaleX),
      Math.ceil(box.height * scaleY),
    );
  }
  context.restore();
  return canvas;
}

export function copyCanvas(source: HTMLCanvasElement) {
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext("2d")?.drawImage(source, 0, 0);
  return canvas;
}
