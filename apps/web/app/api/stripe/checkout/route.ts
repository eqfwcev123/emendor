import { BILLING_ENABLED } from "@emendor/shared";
import { requireMe } from "@/lib/auth";
import { appUrl } from "@/lib/app-url";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!BILLING_ENABLED) return Response.json({ error: "Billing is not open yet." }, { status: 404 });
  const stripe = getStripe();
  const price = process.env.STRIPE_PRICE_PRO;
  if (!stripe || !price) {
    return Response.json({ error: "Add the Stripe secret key and Pro price before checkout." }, { status: 503 });
  }
  const me = await requireMe(request);
  if (!me) return Response.json({ error: "Sign in before upgrading." }, { status: 401 });

  const admin = createAdminClient();
  if (!admin) return Response.json({ error: "Add the Supabase secret key." }, { status: 503 });

  const { data: profile, error } = await admin
    .from("profiles")
    .select("stripe_customer_id, email")
    .eq("id", me.id)
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });

  let customerId = profile?.stripe_customer_id ?? null;
  if (!customerId) {
    const customer = await stripe.customers.create({
      email: me.email ?? undefined,
      metadata: { user_id: me.id },
    });
    customerId = customer.id;
    const { error: updateError } = await admin
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", me.id);
    if (updateError) return Response.json({ error: updateError.message }, { status: 500 });
  }

  const origin = appUrl();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: me.id,
    line_items: [{ price, quantity: 1 }],
    success_url: `${origin}/billing?status=success`,
    cancel_url: `${origin}/billing?status=cancel`,
    metadata: { user_id: me.id },
    subscription_data: { metadata: { user_id: me.id } },
  });

  if (!session.url) return Response.json({ error: "Stripe did not return a checkout URL." }, { status: 502 });
  return Response.json({ url: session.url });
}
