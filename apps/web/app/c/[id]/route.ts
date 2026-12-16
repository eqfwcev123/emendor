import { captureCutoff, captureDocument, renderCaptureHtml, wantsMarkdown } from "@emendor/shared";
import { publicObjectUrl } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = createAdminClient();
  if (!admin) {
    return new Response("Add the Supabase secret key before magic links can be read.", { status: 503 });
  }

  const { id } = await context.params;
  const { data, error } = await admin
    .from("captures")
    .select("id, source_url, dom_markdown, ocr_markdown, ready, capture_assets(storage_key, width, height, sort_order)")
    .eq("id", id)
    .eq("ready", true)
    .gt("created_at", captureCutoff().toISOString())
    .maybeSingle();
  if (error) return new Response(error.message, { status: 500 });
  if (!data) return new Response("That capture was not found. Links expire after 30 days.", { status: 404 });

  const assets = [...(data.capture_assets ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  const images = assets.flatMap((asset) => {
    const url = publicObjectUrl(asset.storage_key);
    if (!url) return [];
    return [{ url, width: asset.width, height: asset.height }];
  });
  const markdown = captureDocument({
    sourceUrl: data.source_url,
    domMarkdown: data.dom_markdown,
    ocrMarkdown: data.ocr_markdown,
    imageUrls: images.map((image) => image.url),
  });

  const url = new URL(request.url);
  if (wantsMarkdown(request.headers.get("accept"), url.searchParams.get("format"))) {
    return new Response(markdown, {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "cache-control": "public, max-age=60",
      },
    });
  }

  return new Response(
    renderCaptureHtml({
      id: data.id,
      markdown,
      images,
    }),
    { headers: { "content-type": "text/html; charset=utf-8" } },
  );
}
