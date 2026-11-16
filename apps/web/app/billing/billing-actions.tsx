"use client";

import { useState } from "react";

export function BillingActions({ pro }: { pro: boolean }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function go(path: string) {
    setPending(true);
    setError("");
    const response = await fetch(path, { method: "POST" });
    const body = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
    setPending(false);
    if (!response.ok || !body?.url) {
      setError(body?.error || "Billing could not start.");
      return;
    }
    window.location.assign(body.url);
  }

  return (
    <div>
      <div className="row">
        {pro ? (
          <button className="button" type="button" disabled={pending} onClick={() => go("/api/stripe/portal")}>
            Manage billing
          </button>
        ) : (
          <button className="button" type="button" disabled={pending} onClick={() => go("/api/stripe/checkout")}>
            Upgrade to Pro
          </button>
        )}
      </div>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
