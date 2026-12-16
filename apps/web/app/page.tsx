import { COPY, HOSTING_ENABLED } from "@emendor/shared";
import { Brackets } from "@/components/brackets";

const sample = `## Checkout error rate
Sprint 42 · acme.example

| Hour | Errors |
| --- | --- |
| 09:00 | 11 |
| 10:00 | 48 |

The error rate is 2.4%.`;

export default function HomePage() {
  return (
    <>
      <header className="site-header">
        <a className="wordmark" href="/">
          Emendor
        </a>
        {HOSTING_ENABLED ? (
          <a className="text-link" href="/login">
            Sign in
          </a>
        ) : null}
      </header>
      <main className="page">
        <section className="hero">
          <div>
            <h1>{COPY.headline}</h1>
            <p className="lede">
              It also works where copy-paste fails: canvas apps and tools you are signed into.
            </p>
            <div className="actions">
              <a className="button" href="/install">
                Add to Chrome
              </a>
            </div>
          </div>
          <div className="demo">
            <Brackets>
              <div className="sample-bar readout">
                <span>acme.example</span>
                <span>Sample</span>
              </div>
              <div className="sample-row">
                <strong>Checkout error rate</strong>
                <span>2.4%</span>
              </div>
              <div className="meter" />
              <p className="readout">842 × 510 · slice 1 of 1</p>
            </Brackets>
            <div className="print">
              <pre>{sample}</pre>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
