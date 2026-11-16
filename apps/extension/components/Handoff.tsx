import { useState } from "react";
import { copyImage } from "../lib/clipboard";

export function Handoff({ slices, markdown }: { slices: HTMLCanvasElement[]; markdown: string }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function copySlice(index: number) {
    setError("");
    try {
      const slice = slices[index];
      if (!slice) return;
      await copyImage(slice);
      setStatus("Copied.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not copy that slice.");
    }
  }

  return (
    <div className="handoff">
      <p className="readout">
        {slices.length} {slices.length === 1 ? "slice" : "slices"}
      </p>
      <pre>{markdown}</pre>
      <div className="row">
        {slices.map((_, index) => (
          <button key={index} type="button" onClick={() => copySlice(index)}>
            Copy slice {index + 1}
          </button>
        ))}
      </div>
      {status ? <p className="note">{status}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}
