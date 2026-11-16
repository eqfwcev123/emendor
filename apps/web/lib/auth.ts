import { createClient } from "@supabase/supabase-js";
import type { MeResponse, Plan } from "@emendor/shared";
import { createAdminClient } from "./supabase/admin";
import { createServerSupabase } from "./supabase/server";

export async function userFromRequest(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const header = request.headers.get("authorization");
  const bearer = header?.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";

  if (bearer) {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    const { data, error } = await supabase.auth.getUser(bearer);
    if (error || !data.user) return null;
    return data.user;
  }

  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

export async function requireMe(request: Request): Promise<MeResponse | null> {
  const user = await userFromRequest(request);
  if (!user) return null;
  const admin = createAdminClient();
  if (!admin) return null;

  await admin.from("profiles").upsert(
    { id: user.id, email: user.email },
    { onConflict: "id", ignoreDuplicates: true },
  );
  const { data } = await admin.from("profiles").select("plan, email").eq("id", user.id).maybeSingle();
  const plan: Plan = data?.plan === "pro" ? "pro" : "free";
  return { id: user.id, email: data?.email ?? user.email ?? null, plan };
}

export async function getPageContext() {
  const supabase = await createServerSupabase();
  if (!supabase) return { configured: false as const };
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { configured: true as const, user: null, supabase };
  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, email")
    .eq("id", data.user.id)
    .maybeSingle();
  const plan: Plan = profile?.plan === "pro" ? "pro" : "free";
  return {
    configured: true as const,
    user: data.user,
    plan,
    email: profile?.email ?? data.user.email ?? null,
    supabase,
  };
}
