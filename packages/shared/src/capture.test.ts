import assert from "node:assert/strict";
import test from "node:test";
import {
  captureCutoff,
  captureDocument,
  captureExpiresAt,
  daysLeft,
  isCaptureExpired,
  magicLinkLimitMessage,
  EXTENSION_ID,
  fittedWidth,
  isExtensionCallback,
  planFromSubscriptionStatus,
  renderCaptureHtml,
  scrollFrameLimit,
  shouldWatermark,
  sliceOffsets,
  wantsMarkdown,
} from "./index.ts";

test("sliceOffsets splits tall captures into 1600px slices", () => {
  assert.deepEqual(sliceOffsets(1600), [{ y: 0, height: 1600 }]);
  assert.deepEqual(sliceOffsets(1601), [
    { y: 0, height: 1600 },
    { y: 1600, height: 1 },
  ]);
  assert.deepEqual(sliceOffsets(0), []);
});

test("fittedWidth caps width and keeps the aspect ratio", () => {
  assert.deepEqual(fittedWidth(3200, 800), { width: 1600, height: 400 });
  assert.deepEqual(fittedWidth(800, 4000), { width: 800, height: 4000 });
});

test("scroll limits and watermark follow the plan when billing is on", () => {
  assert.equal(scrollFrameLimit("free", true), 3);
  assert.equal(scrollFrameLimit("pro", true), 15);
  assert.equal(shouldWatermark("free", "scroll", true), true);
  assert.equal(shouldWatermark("free", "region", true), false);
  assert.equal(shouldWatermark("pro", "scroll", true), false);
});

test("with billing off everyone gets the full scroll and no watermark", () => {
  assert.equal(scrollFrameLimit("free", false), 15);
  assert.equal(shouldWatermark("free", "scroll", false), false);
});

test("hosted captures expire after 30 days", () => {
  const created = "2026-12-01T00:00:00.000Z";
  assert.equal(captureExpiresAt(created).toISOString(), "2026-12-31T00:00:00.000Z");
  assert.equal(isCaptureExpired(created, Date.parse("2026-12-30T23:59:59Z")), false);
  assert.equal(isCaptureExpired(created, Date.parse("2026-12-31T00:00:00Z")), true);
  assert.equal(daysLeft(created, Date.parse("2026-12-30T12:00:00Z")), 1);
  assert.equal(captureCutoff(Date.parse("2026-12-31T00:00:00Z")).toISOString(), created);
  assert.match(magicLinkLimitMessage(created), /2026-12-31/);
});

test("subscription status maps to a plan", () => {
  assert.equal(planFromSubscriptionStatus("active"), "pro");
  assert.equal(planFromSubscriptionStatus("trialing"), "pro");
  assert.equal(planFromSubscriptionStatus("canceled"), "free");
  assert.equal(planFromSubscriptionStatus("past_due"), "free");
});

test("wantsMarkdown prefers an explicit markdown or plain request", () => {
  assert.equal(wantsMarkdown("text/markdown", null), true);
  assert.equal(wantsMarkdown("text/plain", null), true);
  assert.equal(wantsMarkdown("text/html,application/xhtml+xml", null), false);
  assert.equal(wantsMarkdown("text/html,text/plain", null), false);
  assert.equal(wantsMarkdown("*/*", null), false);
  assert.equal(wantsMarkdown("text/html", "md"), true);
  assert.equal(wantsMarkdown(null, null), false);
});

test("captureDocument prefers OCR text and keeps image slices", () => {
  const document = captureDocument({
    sourceUrl: "https://jira.example/browse/1",
    domMarkdown: "from the page",
    ocrMarkdown: "from the chart",
    imageUrls: ["https://cdn.example/0.png"],
  });
  assert.match(document, /from the chart/);
  assert.doesNotMatch(document, /from the page/);
  assert.match(document, /!\[[^\]]+\]\(https:\/\/cdn\.example\/0\.png\)/);
});

test("renderCaptureHtml escapes text and keeps the print", () => {
  const html = renderCaptureHtml({
    id: "abc",
    markdown: "<script>alert(1)</script>",
    images: [{ url: "https://cdn.example/0.png", width: 10, height: 10 }],
  });
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /#e6e8e1/i);
  assert.match(html, /src="https:\/\/cdn\.example\/0\.png"/);
});

test("isExtensionCallback accepts only this extension's identity redirect", () => {
  assert.equal(isExtensionCallback(`https://${EXTENSION_ID}.chromiumapp.org/`), true);
  assert.equal(isExtensionCallback("https://otherextensionidxxxxxxxxxxxxxx.chromiumapp.org/"), false);
  assert.equal(isExtensionCallback(`https://${EXTENSION_ID}.chromiumapp.org.evil.example/`), false);
  assert.equal(isExtensionCallback(`https://${EXTENSION_ID}.chromiumapp.org/path`), false);
  assert.equal(isExtensionCallback(`http://${EXTENSION_ID}.chromiumapp.org/`), false);
  assert.equal(isExtensionCallback(`https://user@${EXTENSION_ID}.chromiumapp.org/`), false);
  assert.equal(isExtensionCallback("not a url"), false);
  assert.equal(isExtensionCallback("https://abc.chromiumapp.org/", "abc"), true);
});
