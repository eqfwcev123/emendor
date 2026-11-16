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

export function extractRegionMarkdown(rect: { left: number; top: number; right: number; bottom: number }) {
  const chunks: string[] = [];
  const seenTables = new Set<HTMLTableElement>();
  const seenBlocks = new Set<HTMLElement>();
  const elements = document.body.querySelectorAll<HTMLElement>(
    "h1,h2,h3,h4,h5,p,li,pre,td,th,caption,figcaption,button,a,label",
  );

  for (const el of elements) {
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const overlaps = box.left < rect.right && box.right > rect.left && box.top < rect.bottom && box.bottom > rect.top;
    if (!overlaps) continue;

    const table = el.closest("table");
    if (table instanceof HTMLTableElement) {
      if (!seenTables.has(table)) {
        seenTables.add(table);
        const markdown = tableToMarkdown(table);
        if (markdown) chunks.push(markdown);
      }
      continue;
    }

    const tag = el.tagName.toLowerCase();
    if ((tag === "a" || tag === "button" || tag === "label") && el.parentElement?.closest("p,li,h1,h2,h3,h4,h5,pre")) {
      continue;
    }
    if ([...seenBlocks].some((parent) => parent.contains(el))) continue;

    const text = (el.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
    if (!text) continue;
    seenBlocks.add(el);
    if (tag === "h1") chunks.push(`# ${text}`);
    else if (tag === "h2") chunks.push(`## ${text}`);
    else if (tag === "h3") chunks.push(`### ${text}`);
    else if (tag === "h4" || tag === "h5") chunks.push(`#### ${text}`);
    else if (tag === "li") chunks.push(`- ${text}`);
    else if (tag === "pre") chunks.push(`\`\`\`\n${text}\n\`\`\``);
    else chunks.push(text);
  }

  const markdown = chunks.join("\n\n").trim();
  if (markdown.length < 20) {
    return markdown
      ? `${markdown}\n\nThis region has little readable text. The image slices carry it.`
      : "This region has no readable text. The image slices carry it.";
  }
  return markdown.slice(0, 100_000);
}
