import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, has, type Query } from "./fake-supabase";

const state = { fake: fakeSupabase() };
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.fake.client }));

const { GET: cron } = await import("@/app/api/cron/expire/route");
const { GET: link } = await import("@/app/c/[id]/route");

beforeEach(() => {
  process.env.CRON_SECRET = "s3cret";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://proj.supabase.test";
  state.fake = fakeSupabase();
});

describe("GET /api/cron/expire", () => {
  it.each([undefined, "Bearer wrong"])("refuses a caller without the secret (%s)", async (header) => {
    const headers: Record<string, string> = header ? { authorization: header } : {};
    const response = await cron(new Request("http://x/api/cron/expire", { headers }));
    expect(response.status).toBe(401);
    expect(state.fake.queries).toHaveLength(0);
  });

  it("refuses everyone when no secret is configured", async () => {
    delete process.env.CRON_SECRET;
    const response = await cron(new Request("http://x", { headers: { authorization: "Bearer " } }));
    expect(response.status).toBe(401);
  });

  it("deletes expired and abandoned captures with their images", async () => {
    let served = false;
    state.fake = fakeSupabase((query: Query) => {
      if (query.calls[0]?.[0] === "select" && !served) {
        served = true;
        return {
          data: [
            { id: "old", capture_assets: [{ storage_key: "u/old/0.png" }, { storage_key: "u/old/1.png" }] },
            { id: "stale", capture_assets: [] },
          ],
        };
      }
      return { data: [] };
    });
    const response = await cron(new Request("http://x", { headers: { authorization: "Bearer s3cret" } }));
    expect(await response.json()).toEqual({ deleted: 2 });
    expect(state.fake.storage.removed).toEqual([["u/old/0.png", "u/old/1.png"]]);
    const select = state.fake.queries[0]!;
    const filter = select.calls.find(([name]) => name === "or")![1] as string;
    expect(filter).toMatch(/^created_at\.lt\..+,and\(ready\.eq\.false,created_at\.lt\..+\)$/);
    expect(has(state.fake.queries[1]!, "in", "id", ["old", "stale"])).toBe(true);
  });
});

describe("GET /c/:id", () => {
  const row = {
    id: "cap-1",
    source_url: "https://example.com/x",
    dom_markdown: "from the page",
    ocr_markdown: null,
    ready: true,
    capture_assets: [
      { storage_key: "u/cap-1/1.png", width: 10, height: 5, sort_order: 1 },
      { storage_key: "u/cap-1/0.png", width: 10, height: 20, sort_order: 0 },
    ],
  };

  it("only serves finished captures younger than 30 days", async () => {
    await link(new Request("http://x/c/cap-1"), { params: Promise.resolve({ id: "cap-1" }) });
    const query = state.fake.queries[0]!;
    expect(has(query, "eq", "ready", true)).toBe(true);
    const gt = query.calls.find(([name]) => name === "gt")!;
    expect(gt[1]).toBe("created_at");
    expect(Math.abs(Date.now() - 30 * 86_400_000 - Date.parse(gt[2] as string))).toBeLessThan(5_000);
  });

  it("is a 404 that mentions expiry when nothing matches", async () => {
    const response = await link(new Request("http://x/c/gone"), { params: Promise.resolve({ id: "gone" }) });
    expect(response.status).toBe(404);
    expect(await response.text()).toMatch(/expire after 30 days/);
  });

  it("serves Markdown to an LLM fetcher, with Storage image URLs in slice order", async () => {
    state.fake = fakeSupabase(() => ({ data: row }));
    const response = await link(new Request("http://x/c/cap-1", { headers: { accept: "text/markdown" } }), {
      params: Promise.resolve({ id: "cap-1" }),
    });
    expect(response.headers.get("content-type")).toMatch(/text\/markdown/);
    const text = await response.text();
    expect(text).toContain("Source: https://example.com/x");
    expect(text).toContain("from the page");
    const first = text.indexOf("https://proj.supabase.test/storage/v1/object/public/captures/u/cap-1/0.png");
    const second = text.indexOf("https://proj.supabase.test/storage/v1/object/public/captures/u/cap-1/1.png");
    expect(first).toBeGreaterThan(-1);
    expect(second).toBeGreaterThan(first);
  });

  it("serves HTML to a browser", async () => {
    state.fake = fakeSupabase(() => ({ data: row }));
    const response = await link(new Request("http://x/c/cap-1", { headers: { accept: "text/html" } }), {
      params: Promise.resolve({ id: "cap-1" }),
    });
    expect(response.headers.get("content-type")).toMatch(/text\/html/);
    expect(await response.text()).toContain('<img src="https://proj.supabase.test/storage/v1/object/public/captures/u/cap-1/0.png"');
  });
});
