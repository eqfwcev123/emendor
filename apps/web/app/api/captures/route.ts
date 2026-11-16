import { COPY, createCaptureId, safeSourceUrl, type CreateCaptureResponse } from "@emendor/shared";
import { z } from "zod";
import { requireMe } from "@/lib/auth";
import { presignPut, r2Configured } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  sourceUrl: z.string().max(2000),
  domMarkdown: z.string().max(200_000),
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
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return Response.json({ error: "Add Supabase keys before a capture can be hosted." }, { status: 503 });
  }
  if (!r2Configured()) {
    return Response.json({ error: "Add Cloudflare R2 keys before a capture can be hosted." }, { status: 503 });
  }

  const me = await requireMe(request);
  if (!me) return Response.json({ error: COPY.signInToHost }, { status: 401 });
  if (me.plan !== "pro") return Response.json({ error: COPY.magicLinkPro }, { status: 402 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "The capture payload was not valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return Response.json({ error: "Add the Supabase secret key before a capture can be hosted." }, { status: 503 });
  }

  const id = createCaptureId();
  const assets = parsed.data.slices.map((slice, index) => ({
    capture_id: id,
    r2_key: `${id}/${index}.png`,
    width: slice.width,
    height: slice.height,
    sort_order: index,
  }));

  const { error: captureError } = await admin.from("captures").insert({
    id,
    user_id: me.id,
    source_url: safeSourceUrl(parsed.data.sourceUrl),
    dom_markdown: parsed.data.domMarkdown,
    ready: false,
  });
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
        key: asset.r2_key,
        url: await presignPut(asset.r2_key),
      })),
    );
    const response: CreateCaptureResponse = { id, uploads };
    return Response.json(response);
  } catch (error) {
    await admin.from("captures").delete().eq("id", id);
    const message = error instanceof Error ? error.message : "Could not prepare the upload.";
    return Response.json({ error: message }, { status: 500 });
  }
}
