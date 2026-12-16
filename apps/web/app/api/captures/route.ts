import {
  COPY,
  MAGIC_LINK_LIMIT,
  captureCutoff,
  captureExpiresAt,
  createCaptureId,
  magicLinkLimitMessage,
  safeSourceUrl,
  type CreateCaptureResponse,
} from "@emendor/shared";
import { z } from "zod";
import { requireMe } from "@/lib/auth";
import { createUploadUrl } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  sourceUrl: z.string().max(2000),
  domMarkdown: z.string().max(200_000),
  ocrMarkdown: z.string().max(200_000).optional(),
  slices: z
    .array(
      z.object({
        width: z.number().int().positive().max(8000),
        height: z.number().int().positive().max(8000),
      }),
    )
    .min(1)
    .max(15),
});

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) {
    return Response.json({ error: "Add Supabase keys before a capture can be hosted." }, { status: 503 });
  }

  const me = await requireMe(request);
  if (!me) return Response.json({ error: COPY.signInToHost }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "The capture payload was not valid." }, { status: 400 });
  }

  // Every capture made in the last 30 days counts, finished or not, so a
  // half-finished upload cannot be used to get around the limit.
  const { data: recent, error: countError } = await admin
    .from("captures")
    .select("created_at")
    .eq("user_id", me.id)
    .gte("created_at", captureCutoff().toISOString())
    .order("created_at", { ascending: true });
  if (countError) return Response.json({ error: countError.message }, { status: 500 });
  if ((recent?.length ?? 0) >= MAGIC_LINK_LIMIT) {
    return Response.json(
      { error: magicLinkLimitMessage(recent?.[0]?.created_at ?? null) },
      { status: 429 },
    );
  }

  const id = createCaptureId();
  const assets = parsed.data.slices.map((slice, index) => ({
    capture_id: id,
    storage_key: `${me.id}/${id}/${index}.png`,
    width: slice.width,
    height: slice.height,
    sort_order: index,
  }));

  const { data: created, error: captureError } = await admin
    .from("captures")
    .insert({
      id,
      user_id: me.id,
      source_url: safeSourceUrl(parsed.data.sourceUrl),
      dom_markdown: parsed.data.domMarkdown,
      ocr_markdown: parsed.data.ocrMarkdown?.trim() || null,
      ready: false,
    })
    .select("created_at")
    .single();
  if (captureError) return Response.json({ error: captureError.message }, { status: 500 });

  const { error: assetError } = await admin.from("capture_assets").insert(assets);
  if (assetError) {
    await admin.from("captures").delete().eq("id", id);
    return Response.json({ error: assetError.message }, { status: 500 });
  }

  try {
    const uploads = await Promise.all(
      assets.map(async (asset, index) => ({
        index,
        key: asset.storage_key,
        url: await createUploadUrl(asset.storage_key),
      })),
    );
    const response: CreateCaptureResponse = {
      id,
      expiresAt: captureExpiresAt(created.created_at).toISOString(),
      uploads,
    };
    return Response.json(response);
  } catch (error) {
    await admin.from("captures").delete().eq("id", id);
    const message = error instanceof Error ? error.message : "Could not prepare the upload.";
    return Response.json({ error: message }, { status: 500 });
  }
}
