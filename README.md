# Ivory Crown Collective

Main website for **Ivory Crown Collective LLC** — web design, software & apps, and IT solutions.

- **Live:** https://ivorycrowncollective.com
- **Host:** Vercel. Keep `netlify.toml` until the Netlify site is retired.
- **Secrets** (Stripe, Resend, Upstash, Turnstile) live in the host’s environment variables, never in git. Production is on Vercel; see [`docs/security.md`](docs/security.md).

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Brand notes

- Logo: `public/brand/logo.png`
- Visual system lives in `src/app/globals.css` (ink / pearl / gold tokens).
- Homepage pillars: **Web Design**, **Software & Apps**, and **IT Solutions**.

## Stack

- Next.js (App Router)
- TypeScript
- Tailwind CSS v4
- Stripe Checkout, Resend, Upstash, Cloudflare Turnstile

Private lead desk: [https://ivorycrowncollective.com/ops](https://ivorycrowncollective.com/ops). Sign in with `OPS_PASSWORD`. Scout bookmarks New Jersey businesses with no site or a weak site. Closer drafts outreach and waits for approval. Approved emails are sent with Resend from `Ivory Crown Collective <phil@ivorycrowncollective.com>` to the lead. Caller can run an approval-gated practice call on the desk: it identifies itself as an AI assistant, talks from the lead brief, and files the outcome. With `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENAI_API_KEY`, the ops room and Caller share that model, keep recent chat context, and answer the request that was asked. Free-tier Groq is preferred, then Gemini, then OpenAI. Model calls are capped at 80 per day and 1,200 per month. Without a key, the room says so plainly and does not invent a reply. A Groq key also speaks practice-call lines in a natural Orpheus voice. Without those keys, the desk uses the best browser voice it can find. The browser can speak and listen on `/ops`. Live phone-network dialing stays off until a carrier key is added. Production Scout uses live Google Places listings and public emails found on those sites. Live searches are capped at 32 per day and 1,000 per month so usage stays inside Google's free Places allowance. Sample fixture leads stay in local development and deliver a practice copy to phil@. Production hides leftover sample leads and emails the real outreach address. Add the page to your home screen for app-style access. Local `npm run dev` keeps the ledger in `.data/ops-store.json`. Production needs `OPS_PASSWORD`, Upstash, and `GOOGLE_PLACES_API_KEY` in Vercel.

See [`docs/security.md`](docs/security.md) for production environment setup.
