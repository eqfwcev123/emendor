# Emendor

Chrome extension that frames a region of the page you are on and turns it into text and images an LLM can read. The Next.js app hosts accounts, billing, magic links, and OCR.

## One-time setup

From the repo root. Node 22 is required. If `pnpm` is not on your PATH, prefix the commands below with `npx pnpm@10.12.4` instead of `pnpm`.

```powershell
pnpm install
copy apps\web\.env.example apps\web\.env.local
copy apps\extension\.env.example apps\extension\.env
```

Development uses the local Supabase stack. Docker has to be running.

```powershell
npx supabase start
npx supabase status -o env
```

Copy the local API URL, publishable (anon) key, and secret (service_role) key into `apps/web/.env.local`:

- `NEXT_PUBLIC_SUPABASE_URL` — API URL, usually `http://127.0.0.1:55421`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — the anon or publishable key
- `SUPABASE_SECRET_KEY` — the service_role or secret key

Put the same URL and publishable key in `apps/extension/.env` as `WXT_SUPABASE_URL` and `WXT_SUPABASE_PUBLISHABLE_KEY`. `WXT_APP_URL` stays `http://localhost:3001`.

`supabase start` applies `supabase/migrations`. Auth emails stay on this machine; open Mailpit at http://127.0.0.1:55424. Studio is http://127.0.0.1:55423. Sign-in redirects are already allowed for `http://localhost:3001/auth/callback`.

Stop the stack with `npx supabase stop`. After you change a migration, run `npx supabase db reset`.

Hosted images live in the `captures` Supabase Storage bucket, which the migrations create. Every signed-in user can host 20 magic links in any 30 days, and each link and its images are deleted after 30 days. Links stop working at 30 days on their own; `GET /api/cron/expire` frees the storage. It needs `Authorization: Bearer $CRON_SECRET`, and `apps/web/vercel.json` schedules it daily on Vercel. To run it locally:

```powershell
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3001/api/cron/expire
```

OCR runs in the extension with each user's own Gemini API key, saved from the toolbar popup. The key stays in the browser and is sent only to Google, so Emendor pays nothing for it.

Billing is switched off with `BILLING_ENABLED = false` in `packages/shared/src/index.ts`. While it is off, nobody is asked to upgrade and the free scroll limit and watermark do not apply. The Stripe routes and webhook stay in the code for later; to turn them on, set the flag, create a $12/month price, fill in the `STRIPE_*` keys, and forward events with `stripe listen --forward-to localhost:3001/api/stripe/webhook`.

Local snipping, clipboard copy and Gemini OCR work without any server keys. Sign-in, magic links and the library need Supabase.

## Run it

Use two terminals.

```powershell
pnpm dev:web
```

Site: http://localhost:3001

```powershell
pnpm dev:extension
```

WXT opens Chrome with the extension loaded. On any page, press `Ctrl+Shift+X` (`Command+Shift+X` on a Mac).

In the capture toolbar, choose how to select:

- **Box** (`B`): drag a rectangle.
- **Circle** (`C`): draw a loop around what matters.
- **Element** (`E`): click a part of the page. `↑` widens to the surrounding element, `↓` narrows back.

Emails, phone numbers, card numbers and API keys in the captured page text are blacked out in the image and
replaced in the Markdown. Undo shows them again. Turn this off in the extension popup.

To load a built extension yourself:

```powershell
pnpm build:extension
```

Then open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and select `apps/extension/.output/chrome-mv3`.

## Other commands

```powershell
pnpm test
pnpm typecheck
pnpm test:e2e
pnpm build:web
pnpm --filter web start
```

`pnpm test` runs the unit tests: shared rules (slicing, limits, expiry, the extension callback), the extension's Gemini, upload and session code, and the web API routes against a stand-in database. `pnpm test:e2e` builds the extension and drives it in Playwright's Chromium on local fixture pages: region and scroll capture (also at 2x), crop, redact, undo, clipboard, the popup's Gemini key, and Read text against a mocked Gemini. Run `npx playwright install chromium` once first; set `HEADED=1` to watch. `pnpm build:web` then `pnpm --filter web start` serves the production site on port 3001.
