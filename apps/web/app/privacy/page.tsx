import type { Metadata } from "next";
import { Header } from "@/components/header";

export const metadata: Metadata = {
  title: "Privacy · Emendor",
  description: "What the Emendor extension and website do with your data.",
};

const UPDATED = "16 December 2026";

// Where people send privacy questions and deletion requests. The Chrome Web
// Store listing needs one; until it is set the page says how to reach us instead.
const CONTACT_EMAIL = "dohyeonee95@gmail.com";

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main className="page policy">
        <h1>Privacy</h1>
        <p className="readout">Last updated {UPDATED}</p>

        <p className="lede">
          Emendor turns part of a web page into an image and text you paste into an AI chat. It does that inside your
          browser. We don&apos;t run ads, use analytics or tracking, or sell or share data with anyone.
        </p>

        <h2>What stays in your browser</h2>
        <ul>
          <li>
            <strong>Captures.</strong> When you capture a page, the image and its text are made on your computer and
            kept only while the editor is open. Closing the editor discards them. Copying puts them on your
            clipboard, and you choose where to paste them.
          </li>
          <li>
            <strong>Automatic redaction.</strong> Emails, phone numbers, card numbers and API keys are found and
            blacked out on your computer. Nothing is sent anywhere to do it.
          </li>
          <li>
            <strong>Settings.</strong> Your starting selection mode, whether redaction is on, and your Gemini API key
            (if you add one) are saved in the extension&apos;s storage in this browser. Removing the extension deletes
            them.
          </li>
        </ul>

        <h2>What leaves your browser</h2>
        <p>
          Only one thing, and only when you ask for it: <strong>Read text</strong>. It sends the capture, as shown in
          the editor with any redactions applied, straight from your browser to Google&apos;s Gemini API, using the
          API key you entered. It does not pass through our servers. Google handles that request under its own terms
          and{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
            privacy policy
          </a>
          , which depend on the kind of key you use. If you never add a key, nothing is sent.
        </p>

        <h2>Permissions the extension asks for</h2>
        <ul>
          <li>
            <strong>Read and change data on websites</strong> and <strong>active tab</strong>: to draw the capture
            overlay over the page you&apos;re on, take a screenshot of it, and read its text. This happens only when you
            open Emendor on that page.
          </li>
          <li>
            <strong>Tabs</strong>: to capture the visible part of the current tab and scroll it for a scrolling-page
            capture.
          </li>
          <li>
            <strong>Storage</strong>: to keep the settings listed above.
          </li>

        </ul>

        <h2>Accounts and shared links</h2>
        <p>
          You don&apos;t need an account, and sign-in is currently turned off. If we turn it on later, it will be
          optional, the extension will ask for one more permission (identity, to open the sign-in window), and it
          will work like this:
        </p>
        <ul>
          <li>Signing in keeps your email address so we can send you a sign-in link.</li>
          <li>
            A shareable link uploads that one capture (its images, text and the page address) so the link can show
            it. Each link and its files are deleted automatically 30 days after it&apos;s made.
          </li>
          <li>
            Account data is stored with Supabase, our database and file storage provider. Deleting your account
            deletes everything linked to it.
          </li>
        </ul>
        <p>We will update this page, and the date at the top, before that happens.</p>

        <h2>Children</h2>
        <p>Emendor isn&apos;t aimed at children under 13, and we don&apos;t knowingly collect data from them.</p>

        <h2>Changes and questions</h2>
        <p>
          If what Emendor does with data changes, we&apos;ll update this page first.{" "}
          {CONTACT_EMAIL ? (
            <>
              Questions or requests: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
            </>
          ) : (
            <>For questions or requests, contact us through the extension&apos;s Chrome Web Store page.</>
          )}
        </p>
      </main>
    </>
  );
}
