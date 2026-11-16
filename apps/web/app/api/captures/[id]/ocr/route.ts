import { requireMe } from "@/lib/auth";
import { ocrSlices } from "@/lib/gemini";
import { r2Configured, readObject } from "@/lib/r2";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const me = await requireMe(request);
  if (!me) return Response.json({ error: "Sign in to run OCR." }, { status: 401 });
  if (me.plan !== "pro") {
    return Response.json({ error: "Cloud OCR is a Pro feature. Upgrade to read this capture." }, { status: 402 });
  }
  if (!process.env.GEMINI_API_KEY) {
    return Response.json({ error: "Add GEMINI_API_KEY before OCR can run." }, { status: 503 });
  }
  if (!r2Configured()) {
    return Response.json({ error: "Add Cloudflare R2 keys before OCR can read the images." }, { status: 503 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ error: "Add the Supabase secret key." }, { status: 503 });

  const { data: capture, error } = await admin
    .from("captures")
    .select("id, user_id, capture_assets(r2_key, sort_order)")
    .eq("id", id)
    .eq("user_id", me.id)
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!capture) return Response.json({ error: "That capture was not found." }, { status: 404 });

  const assets = [...(capture.capture_assets ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  if (assets.length === 0) {
    return Response.json({ error: "This capture has no images to read." }, { status: 400 });
  }

  try {
    const images = await Promise.all(assets.map((asset) => readObject(asset.r2_key)));
    const markdown = await ocrSlices(images);
    if (!markdown) return Response.json({ error: "OCR returned no text." }, { status: 502 });
    const { error: updateError } = await admin
      .from("captures")
      .update({ ocr_markdown: markdown })
      .eq("id", id)
      .eq("user_id", me.id);
    if (updateError) return Response.json({ error: updateError.message }, { status: 500 });
    return Response.json({ markdown });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "OCR failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
