# Security hardening

Ivory Crown Collective’s public site uses multiple defense layers. This note
covers the production secrets and checks you need after deploy.

Production hosting is **Netlify Free**. Do not rely on Vercel preview hostnames
(`VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL`). Canonical production origin is
always `NEXT_PUBLIC_SITE_URL=https://ivorycrowncollective.com`.

## Required production environment

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for Stripe redirects + CSRF Origin allowlist. **Required in prod.** Set to `https://ivorycrowncollective.com`. |
| `STRIPE_SECRET_KEY` | Server-side Checkout (redirect mode — no publishable key needed) |
| `STRIPE_WEBHOOK_SECRET` | Verifies `/api/stripe/webhook` (`checkout.session.completed`) |
| `CONTACT_TO_EMAIL` | Inbox for contact form deliveries |
| `RESEND_API_KEY` | Contact delivery (FormSubmit is disabled in production) |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Rate limits on contact + checkout |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile on **contact and checkout** |

Set these in **Netlify → Site configuration → Environment variables** (Production,
and any Deploy Preview / Branch deploys that should exercise contact or pay).
Then trigger a new deploy. Missing Upstash, Turnstile, Resend, or site URL in
production causes the affected API to **fail closed** (HTTP 503 / 403), not open.

Netlify deploy-preview and branch deploys automatically set `CONTEXT` plus
`DEPLOY_PRIME_URL` / `DEPLOY_URL` / `URL`. Those preview origins are allowlisted
for browser POSTs and Stripe success/cancel redirects. Production `CONTEXT`
does **not** widen the allowlist to `*.netlify.app`.

Stripe Dashboard webhook URL: `https://ivorycrowncollective.com/api/stripe/webhook` (event: `checkout.session.completed`).

## Layers

1. **Browser headers** — CSP (+ Report-Only twin), CSP reporting to `/api/csp-report`, prod-only HSTS preload, COOP/CORP, locked-down Permissions-Policy (`next.config.ts`)
2. **Proxy** (`src/proxy.ts`, Next 16) — first filter: Origin/Referer allowlist + Upstash sliding-window limits on `POST /api/contact` and `POST /api/checkout`. Proxy is not an authorization boundary (it can be bypassed).
3. **Route handlers** — the same origin allowlist and rate limits run again inside `src/app/api/contact/route.ts` and `src/app/api/checkout/route.ts`. Production requests with no `NEXT_PUBLIC_SITE_URL` return 503; failed origin checks return 403; rate limits return 429 with `Retry-After` (or 503 if Upstash is missing in production). Stripe webhook stays on signature verification. `/api/csp-report` keeps its existing in-route rate limit.
4. **Zod validation** — length caps, interest allowlist, offering ID enum, header-injection stripping
5. **Turnstile** — bot check on contact **and** checkout (skipped in local dev when keys are absent)
6. **Stripe integrity** — pinned success/cancel URLs, webhook signature verify, success page retrieves the session before claiming payment, Checkout idempotency keys (offering + IP + 2-minute bucket)

## Where to create each secret

These values are **not** in the repo and cannot be invented by an agent. Create
them in each vendor dashboard, then paste into **Netlify environment variables**
(and `.env.local` for local testing).

| Variable | Where to get it |
| --- | --- |
| `RESEND_API_KEY` | [resend.com/api-keys](https://resend.com/api-keys) — create an API key. Verify/add domain `ivorycrowncollective.com` (or use Resend’s onboarding domain for a quick test). Contact mail goes to `phil@ivorycrowncollective.com`. |
| `UPSTASH_REDIS_REST_URL` | [console.upstash.com](https://console.upstash.com) — create a free Redis DB → **REST API** → `UPSTASH_REDIS_REST_URL` |
| `UPSTASH_REDIS_REST_TOKEN` | Same Upstash Redis page → `UPSTASH_REDIS_REST_TOKEN` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | [dash.cloudflare.com → Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile) — Add widget, hostnames: `ivorycrowncollective.com` (+ `localhost` optional) → **Site Key** |
| `TURNSTILE_SECRET_KEY` | Same Turnstile widget → **Secret Key** |
| `STRIPE_WEBHOOK_SECRET` | [dashboard.stripe.com/webhooks](https://dashboard.stripe.com/webhooks) (**live** mode if `STRIPE_SECRET_KEY` is live) — endpoint `https://ivorycrowncollective.com/api/stripe/webhook`, event `checkout.session.completed` → **Signing secret** (`whsec_...`) |

After pasting into Netlify, redeploy so runtime picks them up.
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` is build-time and **requires a rebuild**.

## Setup recipes

### Upstash

1. Create a free Redis database at [console.upstash.com](https://console.upstash.com)
2. Copy REST URL + token into `.env.local` / Netlify Production env

Limits (per IP):

- Contact: **3** requests / 10 minutes
- Checkout: **5** requests / 10 minutes

Proxy and the route handler each apply these limits. A request that hits both
layers consumes two tokens; a proxy bypass is still capped at the numbers above.

### Cloudflare Turnstile

1. Add a widget at [dash.cloudflare.com → Turnstile](https://dash.cloudflare.com/?to=/:account/turnstile)
2. Set hostnames for `ivorycrowncollective.com` (and localhost for testing)
3. Put site key + secret in env — used by both contact and pay sections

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
- Checkout / contact without Turnstile in prod → 403
- Fake `/pay/success?session_id=cs_test_fake` → does **not** show “Payment received”
- Webhook with bad signature → 400
- Homepage has no construction banner
