"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CaptureActions({ id }: { id: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function copyLink() {
    setError("");
    await navigator.clipboard.writeText(`${window.location.origin}/c/${id}`);
    setStatus("Copied.");
  }

  async function runOcr() {
    setPending(true);
    setError("");
    setStatus("");
    const response = await fetch(`/api/captures/${id}/ocr`, { method: "POST" });
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    setPending(false);
    if (!response.ok) {
      setError(body?.error || "OCR failed.");
      return;
    }
    setStatus("OCR saved.");
    router.refresh();
  }

  return (
    <div>
      <div className="row">
        <button className="button" type="button" onClick={copyLink}>
          Copy link
        </button>
        <button className="button quiet" type="button" disabled={pending} onClick={runOcr}>
          Run OCR
        </button>
      </div>
      {status ? <p className="note">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
