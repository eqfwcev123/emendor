import { requireMe } from "@/lib/auth";
import { removeObjects } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const me = await requireMe(request);
  if (!me) return Response.json({ error: "Sign in to delete a capture." }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return Response.json({ error: "Add the Supabase secret key." }, { status: 503 });

  const { id } = await context.params;
  const { data, error } = await admin
    .from("captures")
    .select("id, capture_assets(storage_key)")
    .eq("id", id)
    .eq("user_id", me.id)
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "That capture was not found." }, { status: 404 });

  try {
    // Files first: if this fails the row stays and the delete can be retried.
    await removeObjects((data.capture_assets ?? []).map((asset) => asset.storage_key));
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not delete the images.";
    return Response.json({ error: message }, { status: 500 });
  }
  const { error: deleteError } = await admin.from("captures").delete().eq("id", id).eq("user_id", me.id);
  if (deleteError) return Response.json({ error: deleteError.message }, { status: 500 });
  return Response.json({ id, deleted: true });
}
