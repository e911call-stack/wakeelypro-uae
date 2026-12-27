# AI_CONTEXT.md — Orientation for Future AI Agents and Consultants

> Purpose: fast, accurate orientation for any AI agent or human consultant working in this
> repository. This is the **UAE-only** deployment of WakeelyPro.

## What this repo is

**WakeelyPro UAE** — a production, Arabic-first RTL legal-technology platform for the
United Arab Emirates: AI document analysis grounded in a UAE-law corpus (federal +
Dubai/Abu Dhabi entries), lawyer directory/booking with AED card payments
(PayTabs default, Telr optional), public legal Q&A, contract generation, a floating
voice assistant, and three back-office surfaces (`/app` citizens, `/attorney` lawyers,
`/admin` RBAC console, `/valet` firm console). Single Next.js 15 App Router app on
Vercel + Neon PostgreSQL (pgvector). Jurisdictions: UAE federal (`AE`) + 7 emirates.
See `UAE_REBUILD_NOTES.md` for the fork's scope and open verification items.

## Ground rules for agents

1. **UAE-only, enforced.** Legacy previous-market artefacts (names, currency,
   phone prefix, locales, law numbers, payment brand) are blocked by
   `scripts/check-guards.sh` + `tests/uae-fork-guards.test.ts`. Examples in
   code/comments/docs must be UAE (33/2021, 25/2025, +971, ar-AE, Asia/Dubai).
2. **Code wins over docs.** There are no historical handoff/audit docs in this
   repo by design; update this file when architecture changes.
3. **Quality gates that actually run**: TypeScript strict (`npm run typecheck`), the Vitest
   suite (`npm test`), ESLint (`npm run lint`, 0 errors, warnings must not increase),
   and `bash scripts/check-guards.sh`. Run `npm run build` when touching routes/config.
4. **Do not touch without understanding** (each fixed a real production incident):
   - `color-scheme: only light` in `src/app/globals.css` + the `color-scheme` light meta in
     `layout.tsx` — defeats Android Chrome force-dark (invisible-text bug).
   - CSP `media-src 'self' blob:` and `Permissions-Policy: microphone=(self)` in
     `next.config.mjs` — both required for voice (recording/playback).
   - Gemini voice request shapes: STT uses **camelCase `inlineData`**; snake_case is rejected
     by v1beta.
   - Payment callback trust model: PayTabs = HMAC-SHA256 of the raw body with the
     Profile ServerKey (`src/lib/payments/paytabs.ts`); Telr = never trust the
     callback payload, re-query with `ivp_method=check`. Confirmations go through
     `confirmPaymentPaidByRef()` (idempotent, amount-checked, atomic transitions).
5. **Authorization pattern**: object access goes through pure shared rules (see
   `src/lib/analysis-access-rules.ts`) and returns **404, never 403**, to avoid existence
   leaks. Fresh role checks (`requireFreshRole`) re-read the DB; page layouts re-verify.
   Unverified lawyers are blocked from business (see `tests/lawyer-verification-gates.test.ts`).
6. **i18n**: three coexisting systems (340-key dictionary in `src/lib/i18n.ts`, cookie-driven
   inline `t(ar,en)` pairs in ~104 server pages, labelAr/labelEn sidebar tables). Arabic is
   default (`<html lang="ar" dir="rtl">` hardcoded); locale rides the `NEXT_LOCALE` cookie.
   Keep ar/en structurally identical. Date locale is `ar-AE`, timezone `Asia/Dubai`.
7. **Money**: AED only. `src/lib/money.ts` is canonical (×100 fils);
   `CONSULTATION_PRICE` default AED 300, env-driven, no statutory floor
   (`src/lib/payments/shared.ts`). Writers must use `toFils()`; readers divide by 100.
8. **Corpus sourcing**: federal excerpts in `data/uae-corpus.ts` summarise UAE
   Legislation Portal texts (Arabic official text prevails — surface `sourceUrl`).
   Entries with `metadata.verified: false` (Dubai/AD local, personal status) must be
   re-verified against official emirate texts before being quoted as verbatim law.

## Architecture map (where things live)

| Area | Path | Notes |
|---|---|---|
| Pages | `src/app/**/page.tsx` | Marketing at root; `/app`, `/attorney`, `/admin`, `/valet` workspaces |
| API | `src/app/api/**/route.ts` | zod validation; `handleApiError`; per-route rate limits |
| Payments (UAE) | `src/lib/payments/{shared,paytabs,telr,server}.ts` | PayTabs default / Telr optional; `createGatewayCheckout`, `confirmPaymentPaidByRef`, callback + return routes under `/api/payments/` |
| AI analysis | `src/lib/ai-gemini.ts` | PII redaction → pgvector RAG → Gemini tool loop (5 UAE law tools) → citation filter → atomic save; mock fallback flagged in AuditLog |
| Law tool layer | `src/lib/legal-corpus/{uae-law,tool-declarations,types,law-number}.ts` + `data/uae-corpus.ts` | Hybrid pgvector+text search; `jurisdictionCode` AE / AE-DU / AE-AZ; API at `/api/mcp/uae-law` |
| Curated scenario Q&A | `data/qa-case-scenarios.ts` + `scripts/seed-qa-scenarios.ts` | 50 editorial case-scenario questions grounded in corpus IDs; `npm run qa:scenarios` publishes them via the shared engine `src/lib/legal/qa-publish.ts` (public_q, editorial answer, AnswerCitation rows); also auto-published by `db:seed`; guards in `tests/qa-scenarios.test.ts` |
| Voice engine | `src/lib/voice-server.ts` | STT OpenAI→Groq→Gemini; TTS ElevenLabs→OpenAI→Azure (ar-AE)→Gemini; per-instance working-model memory |
| Concierge | `src/components/concierge/*`, `src/lib/concierge/*` | Deterministic bilingual NLU (no LLM brain by default); payment refs extract as `PAY-…` |
| Auth | `src/lib/auth.ts`, `session-server.ts`, `email-otp.ts`, `totp.ts` | Passwordless email OTP; 7-day JWT cookie `lnp.session`; sessionVersion revocation; admin TOTP 2FA; site gate in `middleware.ts` — every page needs a verified session EXCEPT `/questions/*` (public Q&A read; actions still auth-gated) |
| PII | `src/lib/legal/pii.ts` + `pii-client.ts` (keep in sync) | UAE phone (+971/05x), Emirates ID (784-…), AE IBAN, passport, case numbers, UAE addresses |
| Pricing | `src/lib/payments/shared.ts`, `src/lib/plans.ts`, `src/lib/bar-fee-schedule.ts` | AED; UAE has no published minimum-fee tariff — fees agreed in writing |
| Schema | `prisma/schema.prisma` | Single UAE baseline migration; pgvector block appended (parity-guarded) |
| Env validation | `instrumentation.ts` | Production boots fail-fast without `JWT_SECRET`(≥32), `DATABASE_URL`, `DIRECT_URL`, Upstash pair |

## Deployment reality

- Push to the production branch → Vercel auto-deploys. Functions region `dxb1`
  (`vercel.json`); keep Neon in the closest available region (aws-me-central-1
  when offered) — functions and DB must move together.
- **Migrations**: `npx prisma migrate deploy` against `DIRECT_URL` applies the UAE
  baseline incl. pgvector objects. `prisma/setup.sql` is an idempotent manual mirror
  (run once in the Neon SQL editor, e.g. after `db push`).
- Seed (fresh DB): `npm run db:seed` creates admin (needs
  `ADMIN_SEED_PHONE` +971… and `ADMIN_SEED_EMAIL` in production), 7-emirate
  jurisdictions, practice areas and the corpus with embeddings when
  `GEMINI_API_KEY` is set. Re-ingest anytime with `npm run corpus:ingest`.
- Health: `GET /api/health` and `GET /api/voice/status`. Law tools:
  `GET /api/mcp/uae-law`. One daily cron (03:00 UTC): `/api/admin/cleanup`.
- Full owner runbook: `DEPLOYMENT.md`.

## Verification commands

```bash
npm ci
npm run typecheck      # must pass
npm test               # Vitest suite — must pass
npm run lint           # 0 errors; warnings must not increase
bash scripts/check-guards.sh   # forbidden patterns + UAE legacy scan
npm run build          # when touching routes/middleware/config
npx tsx scripts/verify-corpus.ts        # after corpus operations
npm run corpus:test-tools               # needs running server + seeded DB
```

Known open items live in `UAE_REBUILD_NOTES.md` (corpus expansion/verification,
Telr merchant-doc check, partner-attorney onboarding, pricing review).
