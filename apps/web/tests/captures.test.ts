import { MAGIC_LINK_LIMIT } from "@emendor/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, has, jsonRequest, type Query } from "./fake-supabase";

const me = { id: "user-1", email: "a@example.com", plan: "free" as const };
const state: { fake: ReturnType<typeof fakeSupabase>; me: typeof me | null } = { fake: fakeSupabase(), me };

vi.mock("@/lib/auth", () => ({ requireMe: async () => state.me }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => state.fake.client }));

const { POST } = await import("@/app/api/captures/route");
const { DELETE } = await import("@/app/api/captures/[id]/route");

const body = {
  sourceUrl: "https://example.com/x",
  domMarkdown: "from the page",
  ocrMarkdown: " from gemini ",
  slices: [
    { width: 800, height: 1600 },
    { width: 800, height: 200 },
  ],
};

function recentRows(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    created_at: new Date(Date.UTC(2026, 11, 1 + index)).toISOString(),
  }));
}

function handlerWith(recent: number) {
  return (query: Query) => {
    if (query.table === "captures" && has(query, "select", "created_at") && has(query, "eq", "user_id", me.id)) {
      return { data: recentRows(recent) };
    }
    if (query.table === "captures" && query.calls[0]?.[0] === "insert") {
      return { data: { created_at: "2026-12-16T00:00:00.000Z" } };
    }
    return undefined;
  };
}

beforeEach(() => {
  state.me = me;
  state.fake = fakeSupabase(handlerWith(0));
});

describe("POST /api/captures", () => {
  it("requires sign-in", async () => {
    state.me = null;
    const response = await POST(jsonRequest("http://x/api/captures", body));
    expect(response.status).toBe(401);
  });

  it("does not ask for Pro while billing is off", async () => {
    const response = await POST(jsonRequest("http://x/api/captures", body));
    expect(response.status).toBe(200);
  });

  it("rejects a bad payload", async () => {
    const response = await POST(jsonRequest("http://x/api/captures", { ...body, slices: [] }));
    expect(response.status).toBe(400);
  });

  it("creates the capture with per-user storage keys and signed uploads", async () => {
    const response = await POST(jsonRequest("http://x/api/captures", body));
    const json = await response.json();
    expect(json.expiresAt).toBe("2027-01-15T00:00:00.000Z");
    expect(json.uploads).toHaveLength(2);
    expect(json.uploads[0].key).toBe(`user-1/${json.id}/0.png`);
    expect(json.uploads[1].url).toContain(`captures/user-1/${json.id}/1.png`);

    const insert = state.fake.queries.find((query) => query.table === "captures" && query.calls[0]?.[0] === "insert")!;
    expect(insert.calls[0]![1]).toMatchObject({
      user_id: "user-1",
      source_url: "https://example.com/x",
      dom_markdown: "from the page",
      ocr_markdown: "from gemini",
      ready: false,
    });
    const assets = state.fake.queries.find((query) => query.table === "capture_assets")!;
    expect((assets.calls[0]![1] as { storage_key: string; sort_order: number }[]).map((row) => row.sort_order)).toEqual([0, 1]);
  });

  it(`allows the ${MAGIC_LINK_LIMIT}th link in 30 days`, async () => {
    state.fake = fakeSupabase(handlerWith(MAGIC_LINK_LIMIT - 1));
    expect((await POST(jsonRequest("http://x/api/captures", body))).status).toBe(200);
  });

  it(`refuses the ${MAGIC_LINK_LIMIT + 1}st and says when a slot opens`, async () => {
    state.fake = fakeSupabase(handlerWith(MAGIC_LINK_LIMIT));
    const response = await POST(jsonRequest("http://x/api/captures", body));
    expect(response.status).toBe(429);
    expect((await response.json()).error).toMatch(/20 links in the last 30 days\. A slot opens on 2026-12-31/);
    expect(state.fake.queries.some((query) => query.calls[0]?.[0] === "insert")).toBe(false);
  });

  it("counts only the last 30 days", async () => {
    await POST(jsonRequest("http://x/api/captures", body));
    const count = state.fake.queries[0]!;
    const gte = count.calls.find(([name]) => name === "gte")!;
    expect(gte[1]).toBe("created_at");
    const cutoff = Date.parse(gte[2] as string);
    expect(Math.abs(Date.now() - 30 * 86_400_000 - cutoff)).toBeLessThan(5_000);
  });

  it("rolls back the capture row when the asset rows fail", async () => {
    state.fake = fakeSupabase((query) => {
      if (query.table === "capture_assets") return { error: { message: "asset insert failed" } };
      return handlerWith(0)(query);
    });
    const response = await POST(jsonRequest("http://x/api/captures", body));
    expect(response.status).toBe(500);
    expect(state.fake.queries.some((query) => query.table === "captures" && query.calls[0]?.[0] === "delete")).toBe(true);
  });
});

describe("DELETE /api/captures/:id", () => {
  const params = { params: Promise.resolve({ id: "cap-1" }) };

  it("removes the images, then the row, for the owner only", async () => {
    state.fake = fakeSupabase((query) =>
      query.calls[0]?.[0] === "select" ? { data: { id: "cap-1", capture_assets: [{ storage_key: "user-1/cap-1/0.png" }] } } : undefined,
    );
    const response = await DELETE(new Request("http://x", { method: "DELETE" }), params);
    expect(response.status).toBe(200);
    expect(has(state.fake.queries[0]!, "eq", "user_id", "user-1")).toBe(true);
    expect(state.fake.storage.removed).toEqual([["user-1/cap-1/0.png"]]);
    const remove = state.fake.queries[1]!;
    expect(remove.calls[0]![0]).toBe("delete");
    expect(has(remove, "eq", "user_id", "user-1")).toBe(true);
  });

  it("is a 404 for someone else's capture", async () => {
    const response = await DELETE(new Request("http://x", { method: "DELETE" }), params);
    expect(response.status).toBe(404);
    expect(state.fake.storage.removed).toEqual([]);
  });

  it("keeps the row when the images cannot be removed, so it can be retried", async () => {
    state.fake = fakeSupabase((query) =>
      query.calls[0]?.[0] === "select" ? { data: { id: "cap-1", capture_assets: [{ storage_key: "k" }] } } : undefined,
    );
    state.fake.storage.failRemove = true;
    const response = await DELETE(new Request("http://x", { method: "DELETE" }), params);
    expect(response.status).toBe(500);
    expect(state.fake.queries.some((query) => query.calls[0]?.[0] === "delete")).toBe(false);
  });
});
