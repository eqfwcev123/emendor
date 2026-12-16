import { BILLING_ENABLED, HOSTING_ENABLED, type Plan } from "@emendor/shared";

export function Header({
  plan,
  signedIn = false,
}: {
  plan?: Plan | null;
  signedIn?: boolean;
}) {
  return (
    <header className="site-header">
      <a className="wordmark" href="/">
        Emendor
      </a>
      <nav className="nav">
        {BILLING_ENABLED && plan ? <span className="readout">{plan === "pro" ? "Pro" : "Free"}</span> : null}
        {HOSTING_ENABLED ? <a href="/library">Library</a> : null}
        {BILLING_ENABLED ? <a href="/billing">Billing</a> : null}
        {HOSTING_ENABLED && !signedIn ? <a href="/login">Sign in</a> : null}
      </nav>
    </header>
  );
}
