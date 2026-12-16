# Automatic redaction and selection modes

## Why

Captures go straight into an LLM chat. People capture dashboards, settings pages and logs, which often show
emails, phone numbers, card numbers and API keys. Hiding them by hand is easy to forget. Framing an exact
component with a drag is also fiddly, and people asked for a looser "circle it" gesture like Google Lens.

## What was built

### Selection modes (capture toolbar)

One switch with three modes, remembered in `chrome.storage.local` (`emendor.selectMode`):

| Mode    | Key | Gesture                                                                                     |
| ------- | --- | ------------------------------------------------------------------------------------------- |
| Box     | B   | Drag a rectangle (unchanged).                                                               |
| Circle  | C   | Draw a loop; the capture is its bounding box plus 10px, clamped to the viewport.            |
| Element | E   | Hover highlights the element under the pointer; ↑ widens to the parent, ↓ narrows back; click or Enter captures. |

Element captures use the element's rect clipped to the viewport, and take text only from that element
(`extractRegionMarkdown(rect, within)`, falling back to `innerText` for plain-div layouts).

### Automatic redaction (on by default, popup toggle `emendor.autoRedact`)

- `packages/shared/src/redact.ts`: `findSensitive`, `redactText`, `describeRedactions`. Kinds: email, phone
  (Korean mobile, international, US), card (13–19 digits, Luhn), Korean resident number (date-checked),
  key (OpenAI, Anthropic, Stripe, GitHub, AWS, Google, Slack, GitLab, JWT, Bearer tokens), secret (value after
  `password:`/`token=`/`api_key:` and similar, or a 32+ character string mixing capitals, small letters and digits).
  Patterns favour precision: dates, amounts, order numbers, hashes, UUIDs and versions are left alone.
- `apps/extension/lib/auto-redact.ts`: walks visible text nodes in the captured area, finds matches, and turns
  each into on-screen boxes with `Range.getClientRects()`. Input values that match black out the whole field.
  Boxes are painted on the cropped capture before it is scaled; the Markdown goes through `redactText`.
- Scroll captures find boxes per frame (after fixed headers are hidden) and stitch the redacted frames.
- The editor shows "Hid N items: … · Undo shows them". The unredacted capture is one Undo away; while it is
  showing, the status warns in red and the copied text is the original. Crops and manual redactions made on top
  of the redacted capture keep it redacted (tracked with a WeakSet of derived canvases).

## Approaches considered

- **Detect on the image (OCR)** — catches text in images, but needs the user's Gemini key and a network round
  trip on every capture. Rejected as the default; Read text remains for image-only text.
- **Detect on page text, box from DOM ranges (chosen)** — instant, offline, exact boxes for real text.
- **Hide matches only in the Markdown** — leaves the values readable in the image, which defeats the point.

## Limits

- Text drawn inside images, canvases, video or cross-origin iframes is not detected.
- Text in closed shadow roots is not walked.
- A value split across elements (for example, a card number in four spans) is not matched.

## Tests

- `packages/shared/src/redact.test.ts` — patterns, false positives, placeholders, summaries.
- `apps/extension/tests/settings.test.ts` — defaults for the two settings.
- `e2e/auto-redact.spec.ts`, `e2e/modes.spec.ts`, plus scroll-capture redaction in `e2e/scroll.spec.ts`.
