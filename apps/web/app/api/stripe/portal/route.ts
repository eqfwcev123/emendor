import { BILLING_ENABLED } from "@emendor/shared";
import { requireMe } from "@/lib/auth";
import { appUrl } from "@/lib/app-url";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!BILLING_ENABLED) return Response.json({ error: "Billing is not open yet." }, { status: 404 });
  const stripe = getStripe();
  if (!stripe) return Response.json({ error: "Add the Stripe secret key." }, { status: 503 });
  const me = await requireMe(request);
  if (!me) return Response.json({ error: "Sign in before managing billing." }, { status: 401 });

  const admin = createAdminClient();
  if (!admin) return Response.json({ error: "Add the Supabase secret key." }, { status: 503 });
  const { data, error } = await admin
    .from("profiles")
    .select("stripe_customer_id")
    .eq("id", me.id)
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data?.stripe_customer_id) {
    return Response.json({ error: "Upgrade before managing billing." }, { status: 400 });
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: data.stripe_customer_id,
    return_url: `${appUrl()}/billing`,
  });
  return Response.json({ url: session.url });
}
