import { COPY } from "@emendor/shared";
import { redirect } from "next/navigation";
import { Brackets } from "@/components/brackets";
import { Header } from "@/components/header";
import { getPageContext } from "@/lib/auth";
import { assetsOf, hostOf, type CaptureRow } from "@/lib/captures";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const context = await getPageContext();
  if (!context.configured) {
    return (
      <>
        <Header />
        <main className="page">
          <h1>Library</h1>
          <p>Add Supabase keys to apps/web/.env.local before cloud history can load.</p>
        </main>
      </>
    );
  }
  if (!context.user) redirect("/login?next=/library");

  if (context.plan !== "pro") {
    return (
      <>
        <Header plan={context.plan} signedIn />
        <main className="page">
          <h1>Library</h1>
          <p>{COPY.cloudHistoryPro}</p>
          <a className="button" href="/billing">
            Upgrade to Pro
          </a>
        </main>
      </>
    );
  }

  const { data, error } = await context.supabase
    .from("captures")
    .select("id, source_url, dom_markdown, ocr_markdown, created_at, ready, capture_assets(r2_key, width, height, sort_order)")
    .eq("ready", true)
    .order("created_at", { ascending: false });

  const captures = (data ?? []) as CaptureRow[];

  return (
    <>
      <Header plan={context.plan} signedIn />
      <main className="page">
        <h1>Library</h1>
        {error ? <p className="error">{error.message}</p> : null}
        {captures.length === 0 ? <p>{COPY.emptyLibrary}</p> : null}
        <div className="library-grid">
          {captures.map((capture) => {
            const assets = assetsOf(capture);
            const thumb = assets.find((asset) => asset.url)?.url;
            return (
              <a className="card" key={capture.id} href={`/library/${capture.id}`}>
                <Brackets active={false}>
                  {thumb ? <img className="thumb" src={thumb} alt="" /> : <div className="thumb" />}
                </Brackets>
                <div className="readout">{hostOf(capture.source_url)}</div>
                <div className="readout">
                  {assets.length} {assets.length === 1 ? "slice" : "slices"}
                </div>
              </a>
            );
          })}
        </div>
      </main>
    </>
  );
}
