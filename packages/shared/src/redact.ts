// Finds personal data and secrets in page text, so a capture can hide them
// before it leaves the screen. The same matches drive the black boxes drawn on
// the image (from the text's on-screen position) and the Markdown text.
// Patterns favour precision: a missed match can still be redacted by hand,
// but hiding ordinary numbers would make every capture worse.

export type SensitiveKind = "email" | "phone" | "card" | "id-number" | "key" | "secret";
export type SensitiveMatch = { start: number; end: number; kind: SensitiveKind };
export type RedactionCounts = Partial<Record<SensitiveKind, number>>;

const ORDER: SensitiveKind[] = ["email", "phone", "card", "id-number", "key", "secret"];

const LABEL: Record<SensitiveKind, [string, string]> = {
  email: ["email", "emails"],
  phone: ["phone number", "phone numbers"],
  card: ["card number", "card numbers"],
  "id-number": ["ID number", "ID numbers"],
  key: ["key", "keys"],
  secret: ["secret", "secrets"],
};

const PLACEHOLDER: Record<SensitiveKind, string> = {
  email: "[email hidden]",
  phone: "[phone hidden]",
  card: "[card number hidden]",
  "id-number": "[ID number hidden]",
  key: "[key hidden]",
  secret: "[secret hidden]",
};

// Lower number wins when two matches overlap.
const PRIORITY: Record<SensitiveKind, number> = { key: 0, card: 1, "id-number": 2, email: 3, phone: 4, secret: 5 };

const TOKEN_EDGE_BEFORE = "(?<![A-Za-z0-9_-])";
const TOKEN_EDGE_AFTER = "(?![A-Za-z0-9_-])";

type Rule = {
  kind: SensitiveKind;
  pattern: RegExp;
  /** Capture group holding the part to hide; the whole match when absent. */
  group?: number;
  accept?: (value: string, match: RegExpExecArray) => boolean;
};

const KEY_SHAPES = [
  "sk-(?:proj-|ant-)?[A-Za-z0-9_-]{16,}",
  "[sr]k_(?:live|test)_[A-Za-z0-9]{16,}",
  "gh[pousr]_[A-Za-z0-9]{30,}",
  "github_pat_[A-Za-z0-9_]{30,}",
  "AKIA[0-9A-Z]{16}",
  "AIza[0-9A-Za-z_-]{35}",
  "xox[abposr]-[A-Za-z0-9-]{10,}",
  "glpat-[A-Za-z0-9_-]{20,}",
  "eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}",
];

function luhn(digits: string) {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function count(value: string, pattern: RegExp) {
  return value.match(pattern)?.length ?? 0;
}

const RULES: Rule[] = [
  { kind: "key", pattern: new RegExp(`${TOKEN_EDGE_BEFORE}(?:${KEY_SHAPES.join("|")})${TOKEN_EDGE_AFTER}`, "g") },
  { kind: "key", pattern: /\bBearer\s+([A-Za-z0-9._~+/-]{16,}=*)/g, group: 1 },
  {
    kind: "secret",
    pattern:
      /\b(?:password|passwd|pwd|passcode|secret|client[_-]?secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[:=]\s*["']?([^\s"',;]{6,})/gi,
    group: 1,
  },
  { kind: "email", pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  {
    kind: "card",
    pattern: /(?<![\d-])\d(?:[ -]?\d){12,18}(?![\d-])/g,
    accept: (value) => {
      const digits = value.replace(/\D/g, "");
      return digits.length >= 13 && digits.length <= 19 && !/^(\d)\1+$/.test(digits) && luhn(digits);
    },
  },
  {
    kind: "id-number",
    pattern: /(?<![\d-])(\d{2})(\d{2})(\d{2})-[1-8]\d{6}(?![\d-])/g,
    accept: (_value, match) => {
      const month = Number(match[2]);
      const day = Number(match[3]);
      return month >= 1 && month <= 12 && day >= 1 && day <= 31;
    },
  },
  { kind: "phone", pattern: /(?<![\d-])01[016789]-?\d{3,4}-?\d{4}(?![\d-])/g },
  { kind: "phone", pattern: /\+\d{1,3}[ .-]?(?:\(\d{1,4}\)[ .-]?)?\d{2,4}(?:[ .-]\d{2,4}){1,3}(?![\d-])/g },
  { kind: "phone", pattern: /(?<![\d-])(?:\(\d{3}\)\s?|\d{3}[ .-])\d{3}[ .-]\d{4}(?![\d-])/g },
  {
    kind: "secret",
    pattern: new RegExp(`${TOKEN_EDGE_BEFORE}[A-Za-z0-9_-]{32,}${TOKEN_EDGE_AFTER}`, "g"),
    // Random-looking: plenty of digits, capitals and small letters together.
    // Hex hashes and UUIDs have no capitals; identifiers have few digits.
    accept: (value) => count(value, /\d/g) >= 4 && count(value, /[A-Z]/g) >= 4 && count(value, /[a-z]/g) >= 4,
  },
];

export function findSensitive(text: string): SensitiveMatch[] {
  const found: SensitiveMatch[] = [];
  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    for (const match of text.matchAll(rule.pattern)) {
      const value = rule.group ? match[rule.group] : match[0];
      if (!value) continue;
      if (rule.accept && !rule.accept(value, match as RegExpExecArray)) continue;
      const offset = rule.group ? match[0].lastIndexOf(value) : 0;
      const start = (match.index ?? 0) + offset;
      found.push({ start, end: start + value.length, kind: rule.kind });
    }
  }

  found.sort((a, b) => a.start - b.start || PRIORITY[a.kind] - PRIORITY[b.kind] || b.end - a.end);
  const kept: SensitiveMatch[] = [];
  for (const match of found) {
    const clash = kept.findIndex((other) => match.start < other.end && other.start < match.end);
    if (clash === -1) {
      kept.push(match);
      continue;
    }
    const other = kept[clash]!;
    if (PRIORITY[match.kind] < PRIORITY[other.kind]) kept[clash] = match;
  }
  return kept.sort((a, b) => a.start - b.start);
}

export function redactText(text: string): { text: string; counts: RedactionCounts } {
  const matches = findSensitive(text);
  const counts: RedactionCounts = {};
  let out = "";
  let cursor = 0;
  for (const match of matches) {
    out += text.slice(cursor, match.start) + PLACEHOLDER[match.kind];
    cursor = match.end;
    counts[match.kind] = (counts[match.kind] ?? 0) + 1;
  }
  return { text: out + text.slice(cursor), counts };
}

export function mergeCounts(...all: RedactionCounts[]): RedactionCounts {
  const total: RedactionCounts = {};
  for (const counts of all) {
    for (const kind of ORDER) {
      if (counts[kind]) total[kind] = (total[kind] ?? 0) + counts[kind]!;
    }
  }
  return total;
}

export function describeRedactions(counts: RedactionCounts): string {
  const parts = ORDER.filter((kind) => counts[kind]).map((kind) => {
    const n = counts[kind]!;
    return `${n} ${LABEL[kind][n === 1 ? 0 : 1]}`;
  });
  if (parts.length === 0) return "";
  const total = ORDER.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
  return `Hid ${total} ${total === 1 ? "item" : "items"}: ${parts.join(", ")}`;
}
