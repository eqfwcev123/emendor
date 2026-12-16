function tableToMarkdown(table: HTMLTableElement) {
  const rows = [...table.rows].map((row) =>
    [...row.cells].map((cell) => (cell.innerText || "").replace(/\s+/g, " ").trim()),
  );
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const normalized = rows.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ""));
  const header = normalized[0] ?? [];
  const divider = header.map(() => "---");
  const lines = [header, divider, ...normalized.slice(1)].map((row) => `| ${row.join(" | ")} |`);
  return lines.join("\n");
}

// Tags whose text is read as one Markdown block.
const BLOCK_TAGS = "h1,h2,h3,h4,h5,h6,p,li,pre,caption,figcaption,dt,dd,blockquote";
// Controls are read on their own only when they are not inside a block above.
const CONTROL_TAGS = "button,a,label";
// Text that is code, hidden, or drawn as part of a picture is left to the image.
const SKIP = "script,style,noscript,template,svg,math,canvas,textarea,select,[aria-hidden='true']";

function isInline(el: Element) {
  const display = getComputedStyle(el).display;
  return display.startsWith("inline") || display === "contents";
}

/** The element whose text is read as one chunk for this text node. */
function unitOf(el: HTMLElement): HTMLElement {
  const block = el.closest<HTMLElement>(BLOCK_TAGS);
  if (block) return block;
  const control = el.closest<HTMLElement>(CONTROL_TAGS);
  if (control) return control;
  // Plain divs and spans: group by the nearest block-level box, so a card's
  // lines stay together. Stop below a box that also holds structured blocks,
  // whose text would otherwise be read twice.
  let unit: HTMLElement = el;
  while (isInline(unit) && unit.parentElement && unit.parentElement !== document.body) unit = unit.parentElement;
  return unit;
}

/** The text of `unit` that is not inside any structured block or table. */
function looseText(unit: HTMLElement) {
  if (!unit.querySelector(`${BLOCK_TAGS},table`)) return unit.innerText || "";
  const parts: string[] = [];
  const walker = document.createTreeWalker(unit, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest(`${BLOCK_TAGS},table,${SKIP}`)) continue;
    parts.push(node.textContent ?? "");
  }
  return parts.join(" ");
}

/**
 * Markdown for the text inside a viewport rectangle, in page order. With
 * `within`, only text from that element and its children is used, as when an
 * element was clicked.
 */
export function extractRegionMarkdown(
  rect: { left: number; top: number; right: number; bottom: number },
  within?: Element | null,
) {
  // Loose lines from the same container (the label, value and note of one card)
  // are joined with single line breaks; everything else is its own paragraph.
  const chunks: { text: string; group: Element | null }[] = [];
  const push = (text: string, group: Element | null = null) => chunks.push({ text, group });
  const seenTables = new Set<HTMLTableElement>();
  const seenUnits = new Set<HTMLElement>();
  const range = document.createRange();
  const root = within && within instanceof HTMLElement ? within : document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || el.closest(SKIP)) continue;

    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const overlaps = box.left < rect.right && box.right > rect.left && box.top < rect.bottom && box.bottom > rect.top;
    if (!overlaps) continue;

    const table = el.closest("table");
    if (table instanceof HTMLTableElement && (!within || within.contains(table))) {
      if (!seenTables.has(table)) {
        seenTables.add(table);
        const markdown = tableToMarkdown(table);
        if (markdown) push(markdown);
      }
      continue;
    }

    const unit = unitOf(el);
    if (seenUnits.has(unit) || [...seenUnits].some((seen) => seen.contains(unit))) continue;
    seenUnits.add(unit);

    const tag = unit.tagName.toLowerCase();
    const structured = unit.matches(`${BLOCK_TAGS},${CONTROL_TAGS}`);
    const raw = structured ? unit.innerText || "" : looseText(unit);
    const text = raw.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) continue;
    if (tag === "h1") push(`# ${text}`);
    else if (tag === "h2") push(`## ${text}`);
    else if (tag === "h3") push(`### ${text}`);
    else if (tag === "h4" || tag === "h5" || tag === "h6") push(`#### ${text}`);
    else if (tag === "li") push(`- ${text}`, unit.parentElement);
    else if (tag === "pre") push(`\`\`\`\n${text}\n\`\`\``);
    else if (tag === "blockquote") push(text.replace(/^/gm, "> "));
    else push(text, structured ? null : unit.parentElement);
  }

  let markdown = chunks
    .map((chunk, index) => {
      const previous = chunks[index - 1];
      if (!previous) return chunk.text;
      const together = chunk.group !== null && chunk.group === previous.group;
      return (together ? "\n" : "\n\n") + chunk.text;
    })
    .join("")
    .trim();
  // A clicked element whose text sits in plain divs or spans has no block tags
  // to read, so fall back to its visible text.
  if (within && markdown.length < 20 && within instanceof HTMLElement) {
    const plain = (within.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
    if (plain.length > markdown.length) markdown = plain;
  }
  if (markdown.length < 20) {
    return markdown
      ? `${markdown}\n\nThis region has little readable text. The image slices carry it.`
      : "This region has no readable text. The image slices carry it.";
  }
  return markdown.slice(0, 100_000);
}
