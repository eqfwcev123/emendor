import { EXTENSION_ID } from "@emendor/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isExtensionCallback, safeNextPath } from "@/lib/app-url";
import { publicObjectUrl } from "@/lib/storage";

vi.mock("@/lib/auth", () => ({ requireMe: async () => ({ id: "u", email: null, plan: "free" }) }));

afterEach(() => {
  delete process.env.NEXT_PUBLIC_EXTENSION_ID;
});

describe("safeNextPath", () => {
  it.each([
    [null, "/library"],
    ["/billing", "/billing"],
    ["//evil.example", "/library"],
    ["https://evil.example", "/library"],
  ])("%s → %s", (value, expected) => expect(safeNextPath(value)).toBe(expected));
});

describe("isExtensionCallback", () => {
  it("uses the pinned ID, or the override when set", () => {
    expect(isExtensionCallback(`https://${EXTENSION_ID}.chromiumapp.org/`)).toBe(true);
    process.env.NEXT_PUBLIC_EXTENSION_ID = "otherid";
    expect(isExtensionCallback(`https://${EXTENSION_ID}.chromiumapp.org/`)).toBe(false);
    expect(isExtensionCallback("https://otherid.chromiumapp.org/")).toBe(true);
  });
});

describe("publicObjectUrl", () => {
  it("builds a public Storage URL and encodes each path segment", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://proj.supabase.test/";
    expect(publicObjectUrl("u 1/cap/0.png")).toBe(
      "https://proj.supabase.test/storage/v1/object/public/captures/u%201/cap/0.png",
    );
  });
});

describe("billing switch", () => {
  it("checkout and portal refuse while billing is off", async () => {
    const { POST: checkout } = await import("@/app/api/stripe/checkout/route");
    const { POST: portal } = await import("@/app/api/stripe/portal/route");
    expect((await checkout(new Request("http://x", { method: "POST" }))).status).toBe(404);
    expect((await portal(new Request("http://x", { method: "POST" }))).status).toBe(404);
  });
});
