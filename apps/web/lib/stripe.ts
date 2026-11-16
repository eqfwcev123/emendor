import Stripe from "stripe";
import { planFromSubscriptionStatus, type Plan } from "@emendor/shared";
import { createAdminClient } from "./supabase/admin";

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export function subscriptionPeriodEnd(subscription: Stripe.Subscription) {
  const seconds = subscription.items.data[0]?.current_period_end;
  return seconds ? new Date(seconds * 1000).toISOString() : null;
}

export async function syncSubscription(userId: string, subscription: Stripe.Subscription) {
  const admin = createAdminClient();
  if (!admin) throw new Error("Add the Supabase secret key before billing can update a plan.");
  const plan: Plan = planFromSubscriptionStatus(subscription.status);
  const { error: profileError } = await admin.from("profiles").update({ plan }).eq("id", userId);
  if (profileError) throw new Error(profileError.message);
  const { error } = await admin.from("subscriptions").upsert({
    id: subscription.id,
    user_id: userId,
    status: subscription.status,
    price_id: subscription.items.data[0]?.price.id ?? null,
    current_period_end: subscriptionPeriodEnd(subscription),
  });
  if (error) throw new Error(error.message);
}

export async function userIdForCustomer(customerId: string) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  return data?.id ?? null;
}
