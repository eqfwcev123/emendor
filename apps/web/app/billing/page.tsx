import { BILLING_ENABLED } from "@emendor/shared";
import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { getPageContext } from "@/lib/auth";
import { BillingActions } from "./billing-actions";

export const dynamic = "force-dynamic";

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  if (!BILLING_ENABLED) {
    return (
      <>
        <Header />
        <main className="page">
          <h1>Billing</h1>
          <p>Emendor is free while billing is not open yet. Every account can host links and read captures with its own Gemini key.</p>
        </main>
      </>
    );
  }
  const context = await getPageContext();
  if (!context.configured) {
    return (
      <>
        <Header />
        <main className="page">
          <h1>Billing</h1>
          <p>Add Supabase keys to apps/web/.env.local before billing can load.</p>
        </main>
      </>
    );
  }
  if (!context.user) redirect("/login?next=/billing");

  const pro = context.plan === "pro";
  return (
    <>
      <Header plan={context.plan} signedIn />
      <main className="page">
        <h1>Billing</h1>
        {pro ? <p>You&apos;re on Pro.</p> : <p>Pro is $12 a month. It hosts magic links, reads captures into Markdown, and keeps your history.</p>}
        {params.status === "success" && !pro ? (
          <p className="note">Payment received. Your plan updates when Stripe confirms it.</p>
        ) : null}
        {params.status === "cancel" ? <p className="note">Checkout closed before payment.</p> : null}
        <BillingActions pro={pro} />
      </main>
    </>
  );
}
