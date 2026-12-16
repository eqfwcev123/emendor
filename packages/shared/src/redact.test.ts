import assert from "node:assert/strict";
import test from "node:test";
import { describeRedactions, findSensitive, redactText } from "./redact.ts";

function kinds(text: string) {
  return findSensitive(text).map((match) => [match.kind, text.slice(match.start, match.end)]);
}

test("finds emails", () => {
  assert.deepEqual(kinds("Contact jane.doe+ops@acme-corp.example now"), [["email", "jane.doe+ops@acme-corp.example"]]);
});

test("finds phone numbers with separators", () => {
  assert.deepEqual(kinds("Call 010-1234-5678 or +1 (415) 555-0132 or 555-867-5309"), [
    ["phone", "010-1234-5678"],
    ["phone", "+1 (415) 555-0132"],
    ["phone", "555-867-5309"],
  ]);
  assert.deepEqual(kinds("mobile 01012345678"), [["phone", "01012345678"]]);
});

test("finds card numbers only when the checksum holds", () => {
  assert.deepEqual(kinds("Visa 4111 1111 1111 1111 exp 12/29"), [["card", "4111 1111 1111 1111"]]);
  assert.deepEqual(kinds("Amex 3782-822463-10005"), [["card", "3782-822463-10005"]]);
  assert.deepEqual(kinds("Order 4111 1111 1111 1112"), []);
});

test("finds Korean resident registration numbers with a real date", () => {
  assert.deepEqual(kinds("주민번호 950214-1234567"), [["id-number", "950214-1234567"]]);
  assert.deepEqual(kinds("ref 951399-1234567"), []);
});

test("finds API keys and tokens by their shape", () => {
  const samples = [
    "sk-proj-AbCdEf0123456789AbCdEf0123",
    "sk-ant-api03-AbCdEf0123456789AbCd",
    "sk_live_51HxAbCdEf0123456789ab",
    "ghp_AbCdEf0123456789AbCdEf0123456789AbCd",
    "github_pat_11ABCDEFG0123456789_abcdefghijklmnop",
    "AKIAIOSFODNN7EXAMPLE",
    "AIzaSyA-AbCdEf0123456789AbCdEf012345678",
    "xoxb-123456789012-1234567890123-AbCdEfGhIjKl",
    "glpat-AbCdEf0123456789AbCd",
    "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
  ];
  for (const sample of samples) {
    assert.deepEqual(kinds(`key ${sample} end`), [["key", sample]], sample);
  }
});

test("hides the token after Bearer and the value after a secret-looking label", () => {
  assert.deepEqual(kinds("Authorization: Bearer abc123DEF456ghi789JKL"), [["key", "abc123DEF456ghi789JKL"]]);
  assert.deepEqual(kinds("Account token: SECRET-4242"), [["secret", "SECRET-4242"]]);
  assert.deepEqual(kinds("password = hunter2!!"), [["secret", "hunter2!!"]]);
  assert.deepEqual(kinds('"api_key": "abcd1234efgh"'), [["secret", "abcd1234efgh"]]);
});

test("finds long random-looking strings", () => {
  assert.deepEqual(kinds("session Zq8vK2mR7xP4nW9bT3yL6cF1hJ5dG0sA here"), [["secret", "Zq8vK2mR7xP4nW9bT3yL6cF1hJ5dG0sA"]]);
});

test("leaves ordinary text alone", () => {
  const ordinary = [
    "Released 2026-12-16 at 10:00",
    "Revenue 1,234,567.89 KRW",
    "Order #4521-8833",
    "commit 9fceb02d0ae598e95dc970b74767f19372d61af8",
    "id 3f2504e0-4f89-11d3-9a0c-0305e82c3301",
    "Version 17.12.0.006",
    "The token field is required.",
    "https://example.com/products/category/very-long-path-segment",
    "Supercalifragilisticexpialidociousness",
  ];
  for (const text of ordinary) assert.deepEqual(kinds(text), [], text);
});

test("redactText replaces matches and counts them by kind", () => {
  const result = redactText("Mail a@b.co and c@d.co, card 4111111111111111, key AKIAIOSFODNN7EXAMPLE");
  assert.equal(
    result.text,
    "Mail [email hidden] and [email hidden], card [card number hidden], key [key hidden]",
  );
  assert.deepEqual(result.counts, { email: 2, card: 1, key: 1 });
  assert.equal(describeRedactions(result.counts), "Hid 4 items: 2 emails, 1 card number, 1 key");
  assert.equal(describeRedactions({}), "");
});
