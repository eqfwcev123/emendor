import { requireMe } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    return Response.json({ error: "Add Supabase keys before sign-in can be checked." }, { status: 503 });
  }
  const me = await requireMe(request);
  if (!me) return Response.json({ error: "Sign in to continue." }, { status: 401 });
  return Response.json(me);
}
