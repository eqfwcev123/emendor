import { captureCutoff } from "@emendor/shared";
import { removeObjects } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BATCH = 100;
const ABANDONED_MS = 24 * 60 * 60 * 1000;

// Deletes hosted captures older than 30 days, and uploads that were never
// finished after a day. Links already refuse expired captures, so this job
// only frees storage; running it late is harmless.
// Vercel Cron calls it with `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed." }, { status: 401 });
  }
  const admin = createAdminClient();
  if (!admin) return Response.json({ error: "Add the Supabase secret key." }, { status: 503 });

  const expiredBefore = captureCutoff().toISOString();
  const abandonedBefore = new Date(Date.now() - ABANDONED_MS).toISOString();
  let deleted = 0;

  for (let round = 0; round < 20; round += 1) {
    const { data, error } = await admin
      .from("captures")
      .select("id, capture_assets(storage_key)")
      .or(`created_at.lt.${expiredBefore},and(ready.eq.false,created_at.lt.${abandonedBefore})`)
      .limit(BATCH);
    if (error) return Response.json({ error: error.message, deleted }, { status: 500 });
    if (!data || data.length === 0) break;

    try {
      await removeObjects(data.flatMap((row) => (row.capture_assets ?? []).map((asset) => asset.storage_key)));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not delete the images.";
      return Response.json({ error: message, deleted }, { status: 500 });
    }
    const ids = data.map((row) => row.id);
    const { error: deleteError } = await admin.from("captures").delete().in("id", ids);
    if (deleteError) return Response.json({ error: deleteError.message, deleted }, { status: 500 });
    deleted += ids.length;
    if (data.length < BATCH) break;
  }

  return Response.json({ deleted });
}
