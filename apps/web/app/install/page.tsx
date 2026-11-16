import { Header } from "@/components/header";

export default function InstallPage() {
  return (
    <>
      <Header />
      <main className="page">
        <h1>Add to Chrome</h1>
        <p>The store listing is not published yet. Load the extension from this computer.</p>
        <ol>
          <li>
            In <code>apps/extension</code>, run <code>pnpm dev</code>. WXT opens Chrome with Emendor loaded.
          </li>
          <li>
            Or build it and choose Load unpacked at <code>chrome://extensions</code>. The folder is{" "}
            <code>apps/extension/.output/chrome-mv3</code>.
          </li>
          <li>On any page, press Ctrl+Shift+X. On a Mac, press Command+Shift+X.</li>
        </ol>
      </main>
    </>
  );
}
