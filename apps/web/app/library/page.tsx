import { CAPTURE_TTL_DAYS, COPY, HOSTING_ENABLED, MAGIC_LINK_LIMIT, captureCutoff, daysLeft } from "@emendor/shared";
import { redirect } from "next/navigation";
import { Brackets } from "@/components/brackets";
import { Header } from "@/components/header";
import { getPageContext } from "@/lib/auth";
import { assetsOf, hostOf, type CaptureRow } from "@/lib/captures";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  if (!HOSTING_ENABLED) redirect("/");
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

  const { data, error } = await context.supabase
    .from("captures")
    .select("id, source_url, dom_markdown, ocr_markdown, created_at, ready, capture_assets(storage_key, width, height, sort_order)")
    .gte("created_at", captureCutoff().toISOString())
    .order("created_at", { ascending: false });

  const recent = (data ?? []) as CaptureRow[];
  // Unfinished uploads still count toward the limit, so the count uses them all.
  const captures = recent.filter((capture) => capture.ready);

  return (
    <>
      <Header plan={context.plan} signedIn />
      <main className="page">
        <h1>Library</h1>
        <p className="readout">
          {recent.length} of {MAGIC_LINK_LIMIT} links used in the last {CAPTURE_TTL_DAYS} days · links are deleted after{" "}
          {CAPTURE_TTL_DAYS} days
        </p>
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
                  {assets.length} {assets.length === 1 ? "slice" : "slices"} · {daysLeft(capture.created_at)}d left
                </div>
              </a>
            );
          })}
        </div>
      </main>
    </>
  );
}
