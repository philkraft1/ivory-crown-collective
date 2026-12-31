# Security hardening

Ivory Crown Collective’s public site uses multiple defense layers. This note
covers the production secrets and checks you need after deploy.

## Required production environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for Stripe redirects + CSRF Origin allowlist. **Required in prod.** Set to `https://ivorycrowncollective.com`. |
| `STRIPE_SECRET_KEY` | Server-side Checkout (redirect mode — no publishable key needed) |
| `STRIPE_WEBHOOK_SECRET` | Verifies `/api/stripe/webhook` (`checkout.session.completed`) |
| `CONTACT_TO_EMAIL` | Inbox for contact form deliveries |
| `CONTACT_FROM_EMAIL` | From address for contact mail |
| `RESEND_API_KEY` | Contact delivery (FormSubmit is disabled in production) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Rate limits on contact, checkout, and failed `/ops` logins, plus the production `/ops` ledger |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile on **contact and checkout** |
| `OPS_PASSWORD` | Password for the private `/ops` lead desk. **Required in prod.** Local `npm run dev` uses `icc-ops-dev` and stores the ledger in `.data/ops-store.json`. |
| `OPS_SESSION_SECRET` | Optional HMAC secret for the ops session cookie. Defaults to `OPS_PASSWORD`. |
| `GOOGLE_PLACES_API_KEY` | Live listing search for Scout. **Required in prod for live leads.** Without it, production `/ops` does not load sample listings. Local `npm run dev` still uses the NJ fixture set. Production Approve emails the lead; leftover sample leads are hidden and are not practice-sent. |
| Caller | Practice calls stay on the signed-in desk. `/ops` may use the browser microphone for speech replies. Optional `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY` lets the ops room and Caller share a conversation model. Desk chat is capped at 80 model replies per day and 1,200 per month. A Groq key also generates natural speech on the server. Live PSTN dialing is not enabled. Chat cannot send email or place a live call unless the existing approval gates already allow that. |

Set these in **Vercel → Project → Settings → Environment Variables** for Production (and Preview if you want forms to work there), then redeploy. Missing Upstash, Turnstile, Resend, or site URL in production causes the affected API to **fail closed** (HTTP 503 / 403), not open.

Stripe Dashboard webhook URL: `https://ivorycrowncollective.com/api/stripe/webhook` (event: `checkout.session.completed`).

Production secrets live in Vercel environment variables. Re-enter each secret from the vendor dashboard. Do not paste secrets into chat or git.

## Layers

1. **Browser headers** — CSP (+ Report-Only twin), CSP reporting to `/api/csp-report`, prod-only HSTS preload, COOP/CORP, locked-down Permissions-Policy (`next.config.ts`). The public site keeps `microphone=()`. `/ops` allows `microphone=(self)` so Caller can hear a practice-call reply.
2. **Proxy** (`src/proxy.ts`, Next 16) — Origin/Referer allowlist on `POST /api/contact` and `POST /api/checkout`
3. **Route handlers** — the same Origin/Referer allowlist **and** Upstash sliding-window limits, plus JSON content-type and body-size checks. Proxy is not an authorization boundary. Failed `POST /api/ops/login` attempts are limited per client IP.
4. **Zod validation** — length caps, interest allowlist, offering ID enum, header-injection stripping
5. **Turnstile** — bot check on contact **and** checkout (skipped in local dev when keys are absent)
6. **Stripe integrity** — pinned success/cancel URLs, webhook signature verify, success page retrieves the session before claiming payment, Checkout idempotency keys (offering + IP + 2-minute bucket)

Client IP for rate limits and Turnstile prefers platform headers (`x-nf-client-connection-ip`, then `x-vercel-forwarded-for`, then `cf-connecting-ip`, then `x-real-ip`) before falling back to the last `X-Forwarded-For` hop.

`'unsafe-inline'` remains in `script-src` and `style-src` because Next.js injects inline bootstrap code, Tailwind emits inline styles, the GA snippet is inline, and a nonce-based CSP would force every page to render dynamically. Overlay pages keep a separate framing policy so TikTok LIVE Studio / OBS can embed them.

## Where to create each secret

These values are **not** in the repo and cannot be invented by an agent. Create
them in each vendor dashboard, then paste into **Vercel Production** env
(and `.env.local` for local testing).

| Variable | Where to get it |
| --- | --- |
| `RESEND_API_KEY` | [resend.com/api-keys](https://resend.com/api-keys) — create an API key. Verify/add domain `ivorycrowncollective.com` (or use Resend’s onboarding domain for a quick test). Contact mail goes to `phil@ivorycrowncollective.com`. |
| `UPSTASH_REDIS_REST_URL` | [console.upstash.com](https://console.upstash.com) — create a free Redis DB → **REST API** → `UPSTASH_REDIS_REST_URL` |
| `UPSTASH_REDIS_REST_TOKEN` | Same Upstash Redis page → `UPSTASH_REDIS_REST_TOKEN` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | [dash.cloudflare.com → Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) — Add widget, hostnames: `ivorycrowncollective.com` (+ `localhost` optional) → **Site Key** |
| `TURNSTILE_SECRET_KEY` | Same Turnstile widget → **Secret Key** |
| `STRIPE_WEBHOOK_SECRET` | [dashboard.stripe.com/webhooks](https://dashboard.stripe.com/webhooks) (**live** mode if `STRIPE_SECRET_KEY` is live) — endpoint `https://ivorycrowncollective.com/api/stripe/webhook`, event `checkout.session.completed` → **Signing secret** (`whsec_...`) |
| `GROQ_API_KEY` | [console.groq.com/keys](https://console.groq.com/keys) — free key for ops-room conversation, Caller conversation, and natural speech. Optional. Preferred when more than one model key is set. |
| `GEMINI_API_KEY` | [aistudio.google.com](https://aistudio.google.com/) — free key for ops-room and Caller conversation. Optional. Does not unlock natural speech. |
| `OPENAI_API_KEY` | OpenAI dashboard — conversation only. Optional. Used after Groq and Gemini. |

After pasting into Vercel Production, redeploy so runtime picks them up. `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is build-time and **requires a rebuild**.

## Setup recipes

### Upstash

1. Create a free Redis database at [console.upstash.com](https://console.upstash.com)
2. Copy REST URL + token into `.env.local` / Vercel Production env

Limits (per IP):

- Contact: **3** requests / 10 minutes
- Checkout: **5** requests / 10 minutes
- Ops login: **5** failed password attempts / 15 minutes

### Cloudflare Turnstile

1. Add a widget at [dash.cloudflare.com → Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile)
2. Set hostnames for `ivorycrowncollective.com` (and localhost for testing)
3. Put site key + secret in env — used by both contact and pay sections

### Google Places

1. Create a Google Cloud API key with Places API (New) enabled
2. Set `GOOGLE_PLACES_API_KEY` in Vercel Production
3. Redeploy so Scout can load live New Jersey listings. Production `/ops` does not fall back to sample businesses.
4. Each Scout search uses one Places Text Search request. The desk caps live searches at 32 per day and 1,000 per month, matching Google's free Text Search Enterprise allowance.

### Resend

1. Create an API key at [resend.com/api-keys](https://resend.com/api-keys)
2. Verify `ivorycrowncollective.com` (or temporarily use `onboarding@resend.dev` as from)
3. Set `RESEND_API_KEY` and `CONTACT_TO_EMAIL` (default inbox: `phil@ivorycrowncollective.com`)

### Stripe webhook

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

In the Dashboard, point a live endpoint at
`https://ivorycrowncollective.com/api/stripe/webhook` and subscribe to
`checkout.session.completed`. Store the signing secret as `STRIPE_WEBHOOK_SECRET`.

### CSP reports

Browsers POST violations to `/api/csp-report`. Reports are logged (redacted) and
discarded — nothing sensitive is stored. A `Content-Security-Policy-Report-Only`
header mirrors the enforcing policy for visibility.

## Manual smoke checks

- Cross-origin `POST /api/contact` → 403
- Burst contact requests → 429 with `Retry-After`
- Five failed `POST /api/ops/login` attempts from one IP, then another attempt → 429 with `Retry-After`
- Checkout / contact without Turnstile in prod → 403
- Fake `/pay/success?session_id=cs_test_fake` → does **not** show “Payment received”
- Webhook with bad signature → 400
- Homepage has no construction banner
