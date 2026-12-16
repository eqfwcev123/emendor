import { BILLING_ENABLED, type Plan } from "@emendor/shared";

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
        <a href="/library">Library</a>
        {BILLING_ENABLED ? <a href="/billing">Billing</a> : null}
        {signedIn ? null : <a href="/login">Sign in</a>}
      </nav>
    </header>
  );
}
