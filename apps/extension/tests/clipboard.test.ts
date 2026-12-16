import { describe, expect, it } from "vitest";
import { copyLabel, copySteps, copyStatus, payloadMarkdown } from "../lib/clipboard";

describe("payloadMarkdown", () => {
  it("leads with the source and says how many slices travel with it", () => {
    expect(payloadMarkdown("  # Title  ", 1, "https://a.example/")).toBe(
      "Source: https://a.example/\n\n# Title",
    );
    expect(payloadMarkdown("x", 3, "https://a.example/")).toContain("This text goes with 3 image slices, in order.");
  });

  it("leaves out empty text, as after a redaction", () => {
    expect(payloadMarkdown("", 1, "https://a.example/")).toBe(
      "Source: https://a.example/",
    );
  });
});

describe("copy sequence", () => {
  it("copies every slice in order, then the text", () => {
    expect(copySteps(2)).toEqual([{ kind: "image", index: 0 }, { kind: "image", index: 1 }, { kind: "text" }]);
    expect([0, 1, 2].map((step) => copyLabel(step, 2))).toEqual(["Copy image 1 of 2", "Copy image 2 of 2", "Copy text"]);
    expect([0, 1].map((step) => copyLabel(step, 1))).toEqual(["Copy image", "Copy text"]);
  });

  it("tells the user what to paste and what comes next", () => {
    expect(copyStatus(0, 1, "⌘C")).toBe("Image copied. Paste it into your chat, then press ⌘C again for the text.");
    expect(copyStatus(0, 2, "⌘C")).toBe("Image 1 of 2 copied. Paste it into your chat, then press ⌘C again for the next image.");
    expect(copyStatus(2, 2, "⌘C")).toBe("Text copied. Paste it with the image and send.");
  });
});
