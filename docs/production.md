# Production preparation

How to ship Emendor: what the first release contains, what has to be ready
before it goes out, how to publish it, and what changes when accounts and
shared links are turned on later.

Last reviewed: 16 December 2026.

---

## 1. What the first release is

The first release is **the Chrome extension on its own**. Everything it does
happens in the user's browser.

| Part | In release 1? | Why |
|---|---|---|
| Extension: capture, redaction, editor, copy | Yes | The product. |
| Read text (Gemini) | Yes | Uses each user's own Gemini key. You pay nothing. |
| Website: home page and `/privacy` | Yes | The store requires a public privacy policy URL. |
| Sign-in and shared links ("magic links") | No | Switched off with `HOSTING_ENABLED = false` in `packages/shared/src/index.ts`. |
| Supabase (database and file storage) | No | Only sign-in and shared links use it. |
| Billing (Stripe) | No | Switched off with `BILLING_ENABLED = false`. Needs a business registration. |

With these switches off:

- The extension runs with every `WXT_SUPABASE_*` value empty.
- The website needs **no environment variables**. Its middleware skips
Supabase when the settings are empty. `/login` and `/library` redirect to the
home page.
- The manifest asks only for `activeTab`, `scripting`, `storage` and `tabs`, plus
access to all `http` and `https` sites.

---

## 2. Release checklist

Work through this list, top to bottom, for the first release. Items marked
**(you)** need your account, payment or decision.

### Accounts

- [x] **(you)** Register as a Chrome Web Store developer at
  ```
  <https://chrome.google.com/webstore/devconsole>. It needs a Google account
  with 2-Step Verification and a one-time US$5 fee.
  ```
- [x] **(you)** In the dashboard's Account tab: set the publisher name, confirm
  ```
  the contact email from the link Google sends, and declare
  **non-trader** (an individual offering a free extension). Switch to
  trader if you start charging.
  ```
- [ ] **(you)** A Vercel account for the website. The free Hobby plan is
  ```
  enough for release 1.
  ```

### Decisions

- [x] **(you)** Contact email for users. Put it in `CONTACT_EMAIL` in
  ```
  `apps/web/app/privacy/page.tsx` and in the store's support field.
  ```
- [ ] **(you)** Public or Unlisted (link only) for the first release.
  ```
  Both go through the same review.
  ```

### Code

- [ ] `pnpm typecheck`, `pnpm test` and `pnpm test:e2e` all pass.
- [x] `version` in `apps/extension/package.json` is right. It is `0.1.0` today.
  ```
  Every upload must be higher than the last one.
  ```
- [ ] Optional, recommended: load the content script only when the user starts
  ```
  a capture, instead of on every page. That removes the need to access all
  sites, which gets a closer and slower review. See
  [section 7](#7-known-gaps).
  ```

### Website

- [ ] Deployed to Vercel ([section 3](#3-deploy-the-website)).
- [ ] `https://<your domain>/privacy` opens and shows the contact email.

### Store assets

- [ ] Screenshots regenerated if the UI changed since the last run
  ```
  ([section 4](#4-build-the-extension-package)).
  ```
- [ ] `<your domain>` placeholders in `docs/store/listing.md` filled in.

---

## 3. Deploy the website

The website is the Next.js app in `apps/web`. For release 1 it only has to
serve the home page and the privacy policy.

1. In Vercel, choose **Add New → Project** and import the GitHub repository

   `emendor`.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and pnpm (the

   repo pins `pnpm@12.29.0` in `package.json`). Leave the build command as is.
3. Add **no environment variables** for release 1.
4. Deploy. Check `https://<project>.vercel.app/` and `/privacy`.
5. Optional: add your own domain under **Settings → Domains**. If you do it

   after submitting to the store, update the privacy policy URL in the
     dashboard.

About the cron job: `vercel.json` at the repo root schedules
`/api/cron/expire` daily at 04:17 UTC to delete expired shared links. In
release 1 there is nothing to delete, and without `CRON_SECRET` the route
answers 401, which is harmless. When the Vercel project's root directory is
`apps/web`, Vercel reads `vercel.json` from that folder, so move the file
there before turning shared links on ([section 6](#6-later-turning-on-accounts-and-shared-links)).

---

## 4. Build the extension package

```bash
pnpm install
pnpm test && pnpm test:e2e
pnpm --filter extension exec wxt zip
```

The zip is written to `apps/extension/.output/extension-<version>-chrome.zip`.
It holds only the shipped entry points (background, content script, popup).
The development harness page is left out of every build unless
`EMENDOR_HARNESS=1` is set. The manifest `key` is left out too: the store
rejects a package that contains it. That field is added only while running
`wxt` in development, so the local extension ID stays fixed.

Store screenshots (1280 × 800) and the promo tile (440 × 280) are made from a
fictional dashboard page. Regenerate them after UI changes:

```bash
pnpm build:extension && STORE_SHOTS=1 npx playwright test e2e/store-shots.spec.ts
```

They are written to `docs/store/`.

---

## 5. Publish to the Chrome Web Store

The text for every field is in [`docs/store/listing.md`](store/listing.md).

1. Dashboard → **Add new item** → upload the zip.
2. **Store listing** tab: name, summary, description, category, language,

   icon, screenshots in order, promo tile, homepage URL, support URL.
3. **Privacy** tab: single purpose, one justification per permission, "No" to

   remote code, tick only **Website content**, tick the three certifications,
     privacy policy URL.
4. **Distribution** tab: free, Public or Unlisted, all regions.
5. **Submit for review.**

What to expect:

- Review usually takes a few days. Because the extension currently runs on
every site, expect the closer review, which can take one to a few weeks.
- Once approved, the item publishes automatically unless you chose to publish
manually.
- A rejection email names the policy that was broken. Fix it, upload again and
resubmit.

### The extension ID

The manifest's `key` in `apps/extension/wxt.config.ts` was generated locally.
It fixes the ID used in development (`cbaieaffkaejjefcchjhllaeeflofibb`, also
`EXTENSION_ID` in `packages/shared`). It is not in the zip you upload. The
store item gets its own ID.

Release 1 doesn't depend on the ID. Sign-in does, because the website only
returns a session to a known extension ID. So before turning sign-in on:

1. Dashboard → your item → **Package** → **View public key**.
2. Copy the text between `BEGIN PUBLIC KEY` and `END PUBLIC KEY` and remove

   the line breaks.
3. Replace `extensionKey` in `apps/extension/wxt.config.ts` with it.
4. Run `pnpm dev:extension` and check the ID at `chrome://extensions` matches

   the dashboard's **Item ID**. The uploaded zip still omits `key`.
5. Set `EXTENSION_ID` in `packages/shared/src/index.ts` to that ID, or set

   `NEXT_PUBLIC_EXTENSION_ID` in Vercel.

### Updates

1. Raise `version` in `apps/extension/package.json`.
2. Run the tests and build the zip (section 4).
3. Dashboard → item → **Package** → **Upload new package**, then **Submit

   for review**. Each update is reviewed again, normally faster than the first.

Users get updates automatically within a few hours of publishing.

---

## 6. Later: turning on accounts and shared links

Do this as one change, after release 1 is live.

### Supabase

1. Create a project at <https://supabase.com>. The free plan is enough to

   start. Pick the region closest to your users.
2. Apply the database setup in `supabase/migrations`, either with the Supabase

   CLI (`npx supabase link`, then `npx supabase db push`) or by running the
     SQL files in order in the dashboard's SQL editor. They create the tables,
     their access rules and the `captures` storage bucket.
3. **Authentication → URL configuration**:
   - Site URL: `https://<your domain>`
   - Redirect URLs: `https://<your domain>/auth/callback`
4. **Authentication → Emails**: the built-in mail sender is rate-limited and

   meant for testing. Before launch, add your own SMTP provider (for example
     Resend or Postmark) so sign-in emails arrive reliably.

### Environment variables

| Where | Variable | Value |
|---|---|---|
| Vercel | `NEXT_PUBLIC_APP_URL` | `https://<your domain>` |
| Vercel | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| Vercel | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key, same page |
| Vercel | `SUPABASE_SECRET_KEY` | Secret key, same page. Server only. Never put it in the extension. |
| Vercel | `CRON_SECRET` | Any long random string |
| Vercel | `NEXT_PUBLIC_EXTENSION_ID` | Only if it differs from `EXTENSION_ID` |
| `apps/extension/.env` at build time | `WXT_APP_URL` | `https://<your domain>` |
| `apps/extension/.env` at build time | `WXT_SUPABASE_URL` | Same as above |
| `apps/extension/.env` at build time | `WXT_SUPABASE_PUBLISHABLE_KEY` | Same as above |

The extension's values are baked into the zip when it is built, so build the
store package with a production `.env`, not the local one.

### Code changes

- [ ] `HOSTING_ENABLED = true` in `packages/shared/src/index.ts`.
- [ ] Add `"identity"` back to `permissions` in `apps/extension/wxt.config.ts`
  ```
  (a comment marks the place). Add its justification to the store's
  Privacy tab: it opens the sign-in window.
  ```
- [ ] Use the store's public key as the manifest key (section 5).
- [ ] Move `vercel.json` into `apps/web` so the daily cleanup job runs.
- [ ] Update `/privacy`: say accounts are on, and give the date. Then update
  ```
  the store's data-usage answers: tick **Personally identifiable
  information** (email address) and keep **Website content** (uploaded
  captures).
  ```
- [ ] Run the tests, deploy the website, then upload the new extension
  ```
  version.
  ```

Limits that apply once links are on: 20 links per user in any 30 days
(`MAGIC_LINK_LIMIT`), and each link and its files are deleted after 30 days
(`CAPTURE_TTL_DAYS`).

---

## 7. Known gaps

| Gap | Effect | Fix |
|---|---|---|
| Content script loads on every `http`/`https` page | Slower, closer store review; about 1.5 MB of script and styles (mostly the embedded fonts) loaded into every page | Inject it only when the user starts a capture. The background script already does this for tabs opened before install. |
| No contact email on the privacy page | The store needs a support contact | Set `CONTACT_EMAIL`. |
| Crop "shake" fix not confirmed on a Mac with always-visible scroll bars | Possible jitter when cropping | Test with System Settings → Appearance → Show scroll bars: Always. |
| Store icon (amber brackets) differs from the in-app logo (amber square) | Looks inconsistent | Redraw `apps/extension/public/icon/*.png` from the logo mark. |
| Billing code is present but off | None while off | Needs a business registration, a Stripe account, and the `STRIPE_*` variables. |

---

## 8. After launch

- Watch the store dashboard for reviews and the user-count graph.
- Reply to user reviews: it is the main feedback channel while there is no
analytics.
- Keep `docs/store/listing.md` and `/privacy` in step with what the extension
does. Any change in what data leaves the browser needs both updated
**before** the release that makes it.
