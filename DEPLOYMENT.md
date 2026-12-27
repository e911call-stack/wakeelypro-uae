# Deployment — WakeelyPro UAE (fresh build)

Owner runbook. This deployment uses **brand-new** accounts/resources: a new
GitHub repo, a new Neon database, new Vercel project, new email/analytics
keys and a UAE payment gateway. Nothing is shared with any previous
deployment. All services below have free tiers suitable for launch
(verify current limits on each provider's page; see README § Free-tier stack).

## 1. Create the new Neon database

1. Create a Neon project (e.g. `wakeelypro-uae`) in the region closest to
   the UAE offered on your plan (`aws-me-central-1` when available).
2. Copy two connection strings:
   - `DATABASE_URL` = pooled string (`-pooler` host, port 5432, `?sslmode=require`)
   - `DIRECT_URL` = direct (non-pooled) string, same credentials

## 2. Import the repo into Vercel

1. Create a new Vercel project importing this GitHub repo.
2. Set **all** production env vars from `.env.example` (names only there —
   values come from each provider). Minimum required to boot in production:
   `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (≥32 random chars),
   `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`,
   `NEXT_PUBLIC_SITE_URL` (your `.ae` domain), `GEMINI_API_KEY`,
   `ADMIN_SEED_PHONE` (+971…), `ADMIN_SEED_EMAIL` (super-admin login).
3. Functions region is already `dxb1` in `vercel.json`. If your plan/region
   availability differs, change it there — and keep DB + functions close.

## 3. Schema, pgvector and seed

Run locally (or in CI) against the new DB:

```bash
npm ci
# .env.local with the values above
npx prisma migrate deploy     # UAE baseline incl. pgvector function + constraints
npm run db:seed               # admin + 7 emirates + practice areas + corpus/embeddings
npm run qa:scenarios          # publish the 50 curated scenario Q&A onto /questions (idempotent)
```

Then, once, in the Neon **SQL Editor**, paste and run `prisma/setup.sql`
(idempotent mirror of the baseline pgvector block; safe to re-run).

Verify: `GET https://YOUR-DOMAIN/api/health` (all ok),
`GET /api/mcp/uae-law` (status operational, articleCount > 0),
`GET /api/voice/status` (provider names only).

## 4. Payments (AED) — PayTabs (default) or Telr

### PayTabs (recommended for UAE)

1. Open a PayTabs UAE merchant account; in the dashboard get your
   **Profile ID** and **Server Key**.
2. Set env: `PAYMENT_PROVIDER=paytabs`, `PAYTABS_PROFILE_ID`,
   `PAYTABS_SERVER_KEY` (endpoint defaults to
   `https://secure.paytabs.com/payment/request`).
3. In PayTabs dashboard integration settings (if prompted):
   callback URL `https://YOUR-DOMAIN/api/payments/callback`,
   return URL `https://YOUR-DOMAIN/api/payments/return`.
   (The app sends both per-transaction; dashboard values are a fallback.)
4. Place a small test booking/consultation end-to-end: checkout opens →
   pay with a test/live card → booking confirms automatically.
   The callback is verified by HMAC-SHA256 of the raw body with your
   Server Key — never disable `PAYTABS_SERVER_KEY` in production once live.

### Telr (alternative)

Set `PAYMENT_PROVIDER=telr`, `TELR_STORE_ID`, `TELR_AUTH_KEY`
(and `TELR_TEST_MODE=1` while testing). Before go-live, confirm the
create-link parameter names against your Telr merchant documentation
(`docs.telr.com`) — confirmation itself is safe regardless, because the
app re-queries Telr server-to-server and never trusts the callback body.

### Manual bank-transfer fallback (no gateway yet)

Leave gateway keys unset and set `PAYMENT_BANK_IBAN` (+ optional
`PAYMENT_MERCHANT_NAME`). Checkout buttons disappear; users get UAE
bank-transfer instructions with a `PAY-…` reference, and admins confirm
via *Verify payment* (reason required, audit-logged). Prefer enabling a
gateway before public launch so confirmations are automatic.

## 5. Email, storage, analytics (free tiers)

- **Resend**: verify your sending domain, set `RESEND_API_KEY` (+ optional
  `RESEND_FROM`). OTP emails depend on it.
- **Vercel Blob**: create a private store, set `BLOB_READ_WRITE_TOKEN`.
- **Upstash**: create a Redis DB, set both URL vars (required in prod).
- **PostHog** (optional): `NEXT_PUBLIC_POSTHOG_KEY`.
- **Sentry** (optional): DSN vars.

## 6. Go-live checklist

- [ ] `npm run typecheck && npm test && npm run lint && npm run check:guards` all pass on the release commit
- [ ] `/api/health` all ok; `/api/mcp/uae-law` operational with the full corpus
- [ ] Admin login via email OTP works; admin is SUPER_ADMIN (seed promotes `ADMIN_SEED_EMAIL`)
- [ ] One real AED test transaction (or manual-transfer + admin verify) completes a booking
- [ ] Voice assistant responds (needs only `GEMINI_API_KEY`)
- [ ] Legal corpus smoke: `npm run corpus:test-tools` with `BASE_URL=https://YOUR-DOMAIN`
- [ ] Domain `.ae` attached; canonical URL env matches; cron `/api/admin/cleanup` responding (`CRON_SECRET` set)
- [ ] Rollback plan noted: Vercel instant rollback to previous deployment; DB changes are additive-only per baseline

## Notes

- **Vercel Hobby ≠ commercial**: move to Vercel Pro before charging customers if your plan requires it.
- Daily cron runs 03:00 UTC via `CRON_SECRET` header.
- Rotating secrets: change in provider + Vercel env, redeploy. Never commit `.env*` files (only `.env.example` with names).
