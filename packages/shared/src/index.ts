export const SLICE_MAX_EDGE = 1600;
export const FREE_SCROLL_FRAMES = 3;
export const PRO_SCROLL_FRAMES = 15;

// Chrome derives the extension ID from the public key pinned in wxt.config.ts,
// so every build (dev, unpacked, store) has this ID. Change it with the key.
export const EXTENSION_ID = "cbaieaffkaejjefcchjhllaeeflofibb";

// Billing stays off until Stripe can be set up. While it is off nobody can
// upgrade, so the paid limits on local features are lifted for everyone.
export const BILLING_ENABLED = false;
/** Accounts and magic links. Off until the hosted database is set up; capture and copy need neither. */
export const HOSTING_ENABLED = false;

// Every signed-in user may host this many links in any rolling 30 days, and
// each hosted capture is deleted after CAPTURE_TTL_DAYS.
export const MAGIC_LINK_LIMIT = 20;
export const CAPTURE_TTL_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

// Supabase Storage bucket that holds hosted image slices (public read).
export const CAPTURE_BUCKET = "captures";

// OCR runs in the extension with the user's own Gemini key.
export const GEMINI_MODEL = "gemini-3.5-flash-lite";
export const OCR_PROMPT = `These images are vertical slices of one framed screen capture, in order from top to bottom.
Write Markdown that preserves the headings, tables, labels, and numbers you can see.
If a chart is visible, include a table of the values you can read.
Do not invent rows, prices, or labels.
Black boxes are redactions: do not guess what is under them.
Skip surrounding browser chrome that is not part of the framed content.`;

export const COPY = {
  magicLinkPro: "Magic links are a Pro feature. Upgrade to host this capture.",
  signInToHost: "Sign in to host a capture.",
  emptyLibrary: "No captures yet. Press Ctrl+Shift+X on any page.",
  cloudHistoryPro: "Cloud history is part of Pro. Upgrade to keep captures here.",
  shortcutHint: "On any page, press Ctrl+Shift+X.",
  headline: "Frame the part Claude should see.",
} as const;

export type Plan = "free" | "pro";

export type MeResponse = {
  id: string;
  email: string | null;
  plan: Plan;
};

export type SliceMeta = {
  width: number;
  height: number;
};

export type CreateCaptureRequest = {
  sourceUrl: string;
  domMarkdown: string;
  ocrMarkdown?: string;
  slices: SliceMeta[];
};

export type CreateCaptureResponse = {
  id: string;
  expiresAt: string;
  uploads: { index: number; url: string; key: string }[];
};

export function scrollFrameLimit(plan: Plan, billing = BILLING_ENABLED): number {
  if (!billing) return PRO_SCROLL_FRAMES;
  return plan === "pro" ? PRO_SCROLL_FRAMES : FREE_SCROLL_FRAMES;
}

export function shouldWatermark(
  plan: Plan,
  kind: "region" | "scroll",
  billing = BILLING_ENABLED,
): boolean {
  if (!billing) return false;
  return plan !== "pro" && kind === "scroll";
}

export function captureCutoff(now = Date.now()): Date {
  return new Date(now - CAPTURE_TTL_DAYS * DAY_MS);
}

export function captureExpiresAt(createdAt: string | Date): Date {
  return new Date(new Date(createdAt).getTime() + CAPTURE_TTL_DAYS * DAY_MS);
}

export function isCaptureExpired(createdAt: string | Date, now = Date.now()): boolean {
  return captureExpiresAt(createdAt).getTime() <= now;
}

export function daysLeft(createdAt: string | Date, now = Date.now()): number {
  return Math.max(0, Math.ceil((captureExpiresAt(createdAt).getTime() - now) / DAY_MS));
}

export function magicLinkLimitMessage(oldestCreatedAt: string | Date | null): string {
  const base = `You have hosted ${MAGIC_LINK_LIMIT} links in the last ${CAPTURE_TTL_DAYS} days.`;
  if (!oldestCreatedAt) return base;
  const opens = captureExpiresAt(oldestCreatedAt).toISOString().slice(0, 10);
  return `${base} A slot opens on ${opens}, or delete a link in your library.`;
}

export function planFromSubscriptionStatus(status: string): Plan {
  return status === "active" || status === "trialing" ? "pro" : "free";
}

export function fittedWidth(
  width: number,
  height: number,
  maxWidth = SLICE_MAX_EDGE,
): { width: number; height: number } {
  if (width <= maxWidth || width <= 0 || height <= 0) {
    return { width: Math.max(0, Math.round(width)), height: Math.max(0, Math.round(height)) };
  }
  const scale = maxWidth / width;
  return {
    width: maxWidth,
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function sliceOffsets(
  height: number,
  maxHeight = SLICE_MAX_EDGE,
): { y: number; height: number }[] {
  if (height <= 0 || maxHeight <= 0) return [];
  const slices: { y: number; height: number }[] = [];
  for (let y = 0; y < height; y += maxHeight) {
    slices.push({ y, height: Math.min(maxHeight, height - y) });
  }
  return slices;
}

export function wantsMarkdown(accept: string | null, format: string | null): boolean {
  if (format === "md") return true;
  if (!accept) return false;
  const types = accept.split(",").map((part) => part.split(";")[0]?.trim().toLowerCase() ?? "");
  if (types.includes("text/markdown") || types.includes("text/x-markdown")) return true;
  return types.includes("text/plain") && !types.includes("text/html");
}

// The sign-in handoff puts the session tokens in this URL's hash, so only the
// Emendor extension's own identity redirect may receive them.
export function isExtensionCallback(value: string, extensionId: string = EXTENSION_ID): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.host === `${extensionId}.chromiumapp.org` &&
    url.pathname === "/" &&
    !url.username &&
    !url.password
  );
}

export function safeSourceUrl(value: string): string {
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    return "";
  }
  return "";
}

export function createCaptureId(now = Date.now()): string {
  const time = now.toString(36);
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  let rand = "";
  for (const byte of bytes) rand += byte.toString(36).padStart(2, "0");
  return `${time}${rand}`;
}

export function captureDocument(input: {
  sourceUrl?: string | null;
  domMarkdown?: string | null;
  ocrMarkdown?: string | null;
  imageUrls: string[];
}): string {
  const source = input.sourceUrl ? `Source: ${input.sourceUrl}` : "";
  const body = (input.ocrMarkdown?.trim() || input.domMarkdown?.trim() || "").trim();
  const images = input.imageUrls.map((url, index) => `![Slice ${index + 1}](${url})`).join("\n\n");
  return [source, body, images].filter((part) => part.length > 0).join("\n\n");
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    if (character === "&") return "&amp;";
    if (character === "<") return "&lt;";
    if (character === ">") return "&gt;";
    if (character === '"') return "&quot;";
    return "&#39;";
  });
}

export function renderCaptureHtml(input: {
  id: string;
  markdown: string;
  images: { url: string; width: number; height: number }[];
}): string {
  const images = input.images
    .filter((image) => image.url.startsWith("https://") || image.url.startsWith("http://"))
    .map(
      (image) =>
        `<img src="${escapeHtml(image.url)}" width="${image.width}" height="${image.height}" alt="Slice">`,
    )
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Emendor capture</title>
  <link rel="alternate" type="text/markdown" href="?format=md">
  <style>
    :root { color-scheme: light; }
    body { margin: 0; background: #e6e8e1; color: #141311; font: 16px/1.5 "Atkinson Hyperlegible", "Segoe UI", sans-serif; }
    header { display: flex; justify-content: space-between; gap: 16px; padding: 14px 22px; background: #242220; color: #f3f0ea; }
    .word { font-weight: 700; }
    .readout { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 12px; letter-spacing: 0.02em; }
    main { max-width: 880px; margin: 0 auto; padding: 28px 20px 64px; }
    img { display: block; max-width: 100%; height: auto; margin: 0 0 18px; }
    pre { white-space: pre-wrap; font: 14px/1.55 "JetBrains Mono", ui-monospace, monospace; }
  </style>
</head>
<body>
  <header>
    <div class="word">Emendor</div>
    <div class="readout">${escapeHtml(input.id)}</div>
  </header>
  <main>
    ${images}
    <pre>${escapeHtml(input.markdown)}</pre>
  </main>
</body>
</html>`;
}
export * from "./redact.ts";
