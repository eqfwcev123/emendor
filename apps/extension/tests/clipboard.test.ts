import { describe, expect, it } from "vitest";
import { payloadMarkdown } from "../lib/clipboard";

describe("payloadMarkdown", () => {
  it("leads with the source and says how many slices travel with it", () => {
    expect(payloadMarkdown("  # Title  ", 1, "https://a.example/")).toBe(
      "Source: https://a.example/\n\n# Title\n\n1 image slice is on the clipboard with this text.",
    );
    expect(payloadMarkdown("x", 3, "https://a.example/")).toContain("3 image slices. Paste them in order");
  });

  it("leaves out empty text, as after a redaction", () => {
    expect(payloadMarkdown("", 1, "https://a.example/")).toBe(
      "Source: https://a.example/\n\n1 image slice is on the clipboard with this text.",
    );
  });
});
