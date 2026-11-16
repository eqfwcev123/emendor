import { requireMe } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const me = await requireMe(request);
  if (!me) return Response.json({ error: "Sign in to host a capture." }, { status: 401 });
  const { id } = await context.params;
  const admin = createAdminClient();
  if (!admin) return Response.json({ error: "Add the Supabase secret key." }, { status: 503 });

  const { data, error } = await admin
    .from("captures")
    .update({ ready: true })
    .eq("id", id)
    .eq("user_id", me.id)
    .select("id")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "That capture was not found." }, { status: 404 });
  return Response.json({ id: data.id, ready: true });
}
