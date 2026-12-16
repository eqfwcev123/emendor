import { captureCutoff, captureDocument, daysLeft } from "@emendor/shared";
import { notFound, redirect } from "next/navigation";
import { Brackets } from "@/components/brackets";
import { Header } from "@/components/header";
import { getPageContext } from "@/lib/auth";
import { assetsOf, hostOf, type CaptureRow } from "@/lib/captures";
import { CaptureActions } from "./actions";

export const dynamic = "force-dynamic";

export default async function CapturePage({ params }: { params: Promise<{ id: string }> }) {
  const context = await getPageContext();
  if (!context.configured) {
    return (
      <>
        <Header />
        <main className="page">
          <h1>Capture</h1>
          <p>Add Supabase keys to apps/web/.env.local before this capture can load.</p>
        </main>
      </>
    );
  }
  if (!context.user) redirect("/login?next=/library");

  const { id } = await params;
  const { data, error } = await context.supabase
    .from("captures")
    .select("id, source_url, dom_markdown, ocr_markdown, created_at, ready, capture_assets(storage_key, width, height, sort_order)")
    .eq("id", id)
    .gte("created_at", captureCutoff().toISOString())
    .maybeSingle();
  if (error) {
    return (
      <>
        <Header plan={context.plan} signedIn />
        <main className="page">
          <p className="error">{error.message}</p>
        </main>
      </>
    );
  }
  if (!data) notFound();

  const capture = data as CaptureRow;
  const assets = assetsOf(capture);
  const markdown = captureDocument({
    sourceUrl: capture.source_url,
    domMarkdown: capture.dom_markdown,
    ocrMarkdown: capture.ocr_markdown,
    imageUrls: assets.flatMap((asset) => (asset.url ? [asset.url] : [])),
  });

  return (
    <>
      <Header plan={context.plan} signedIn />
      <main className="page">
        <p className="readout">
          {hostOf(capture.source_url)} · {assets.length} {assets.length === 1 ? "slice" : "slices"} ·{" "}
          {capture.ocr_markdown ? "Read with Gemini" : "From the page"} · deleted in {daysLeft(capture.created_at)}{" "}
          {daysLeft(capture.created_at) === 1 ? "day" : "days"}
        </p>
        <div className="detail">
          <Brackets active={false}>
            {assets.map((asset) =>
              asset.url ? (
                <img key={asset.storage_key} src={asset.url} alt="" width={asset.width} height={asset.height} />
              ) : (
                <p key={asset.storage_key}>Add NEXT_PUBLIC_SUPABASE_URL to show this slice.</p>
              ),
            )}
          </Brackets>
          <div>
            <CaptureActions id={capture.id} />
            <pre className="markdown">{markdown}</pre>
          </div>
        </div>
      </main>
    </>
  );
}
