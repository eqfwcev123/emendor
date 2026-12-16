"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CaptureActions({ id }: { id: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function copyLink() {
    setError("");
    await navigator.clipboard.writeText(`${window.location.origin}/c/${id}`);
    setStatus("Copied.");
  }

  async function remove() {
    if (!confirming) {
      setConfirming(true);
      setStatus("Delete removes the link and its images for good. Press Delete again to confirm.");
      return;
    }
    setPending(true);
    setError("");
    setStatus("");
    const response = await fetch(`/api/captures/${id}`, { method: "DELETE" });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    setPending(false);
    setConfirming(false);
    if (!response.ok) {
      setError(body?.error || "Could not delete this capture.");
      return;
    }
    router.replace("/library");
    router.refresh();
  }

  return (
    <div>
      <div className="row">
        <button className="button" type="button" onClick={copyLink}>
          Copy link
        </button>
        <button className="button quiet" type="button" disabled={pending} onClick={remove}>
          {confirming ? "Delete for good" : "Delete"}
        </button>
      </div>
      {status ? <p className="note">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
