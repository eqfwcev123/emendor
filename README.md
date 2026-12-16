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

- `NEXT_PUBLIC_SUPABASE_URL` — API URL, usually `http://127.0.0.1:54321`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — the anon or publishable key
- `SUPABASE_SECRET_KEY` — the service_role or secret key

Put the same URL and publishable key in `apps/extension/.env` as `WXT_SUPABASE_URL` and `WXT_SUPABASE_PUBLISHABLE_KEY`. `WXT_APP_URL` stays `http://localhost:3001`.

`supabase start` applies `supabase/migrations`. Auth emails stay on this machine; open Mailpit at http://127.0.0.1:54324. Studio is http://127.0.0.1:54323. Sign-in redirects are already allowed for `http://localhost:3001/auth/callback`.

Stop the stack with `npx supabase stop`. After you change a migration, run `npx supabase db reset`.

Create a Stripe price of $12/month and put its id in `STRIPE_PRICE_PRO`. Use test keys until you are ready to charge.

For local billing, forward Stripe events:

```powershell
stripe listen --forward-to localhost:3001/api/stripe/webhook
```

Copy the webhook signing secret into `STRIPE_WEBHOOK_SECRET`.

Create a Cloudflare R2 bucket, put its credentials in `.env.local`, and set `R2_PUBLIC_BASE_URL` to a public URL for that bucket. Put a Gemini API key in `GEMINI_API_KEY`.

Local snipping and clipboard copy work without any of these keys. Sign-in, magic links, history, and OCR need them.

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

To load a built extension yourself:

```powershell
pnpm build:extension
```

Then open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and select `apps/extension/.output/chrome-mv3`.

## Other commands

```powershell
pnpm test
pnpm typecheck
pnpm build:web
pnpm --filter web start
```

`pnpm test` checks capture slicing, plan limits, and magic-link Markdown. `pnpm build:web` then `pnpm --filter web start` serves the production site on port 3001.
