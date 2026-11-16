import { captureDocument } from "@emendor/shared";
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
  if (context.plan !== "pro") redirect("/billing");

  const { id } = await params;
  const { data, error } = await context.supabase
    .from("captures")
    .select("id, source_url, dom_markdown, ocr_markdown, created_at, ready, capture_assets(r2_key, width, height, sort_order)")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    return (
      <>
        <Header plan="pro" signedIn />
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
      <Header plan="pro" signedIn />
      <main className="page">
        <p className="readout">
          {hostOf(capture.source_url)} · {assets.length} {assets.length === 1 ? "slice" : "slices"} ·{" "}
          {capture.ocr_markdown ? "Cloud OCR" : "From the page"}
        </p>
        <div className="detail">
          <Brackets active={false}>
            {assets.map((asset) =>
              asset.url ? (
                <img key={asset.r2_key} src={asset.url} alt="" width={asset.width} height={asset.height} />
              ) : (
                <p key={asset.r2_key}>Add R2_PUBLIC_BASE_URL to show this slice.</p>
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
