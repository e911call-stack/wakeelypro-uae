# WakeelyPro — UAE

A production Arabic-first (RTL) legal-technology platform for the **United Arab Emirates**: AI document analysis grounded in a UAE-law corpus (federal laws + Dubai/Abu Dhabi local entries), lawyer directory/booking with UAE card payments (AED), public legal Q&A, contract generation, a floating voice assistant, and back-office surfaces (`/app` citizens, `/attorney` lawyers, `/admin` RBAC console, `/valet` firm console). Single Next.js 15 App Router app on Vercel + Neon PostgreSQL (pgvector).

> Deploying this fresh UAE build? Follow **[DEPLOYMENT.md](./DEPLOYMENT.md)** step by step (new GitHub repo → new Neon DB → Vercel → corpus ingest → payment gateway).

## Tech stack

- **Next.js 15** (App Router) + **TypeScript** + **Tailwind CSS**
- **Prisma** + **PostgreSQL (Neon)** with **pgvector** — schema in `prisma/schema.prisma`, single UAE baseline migration in `prisma/migrations/20261221000000_baseline_uae/`
- **Payments:** PayTabs UAE hosted checkout by default (`PAYMENT_PROVIDER=paytabs`); Telr supported as an alternative. AED only, stored as fils (×100) via `src/lib/money.ts`. Manual UAE bank-transfer fallback when no gateway keys are set.
- **Vercel Blob** — private document storage (signed URLs only)
- **Self-hosted email OTP** — Resend (preferred) or SMTP fallback, no external auth IdP
- **Gemini** for analysis/voice/embeddings with provider fallbacks (see `.env.example`)
- **Tajawal** (Arabic) + **Inter** (Latin) typography, **lucide-react** icons, **zod** validation

### Free-tier stack (launch configuration)

Chosen so the app runs at zero platform cost until traffic justifies upgrades (verify current limits on each provider's page before launch):

| Service | Use | Free tier (approx.) | Upgrade trigger |
| --- | --- | --- | --- |
| GitHub | private repo + CI | free | — |
| Neon | Postgres + pgvector | ~0.5 GB storage, limited compute hours | corpus/documents outgrow storage |
| Vercel | hosting (region `dxb1`) | Hobby limits — **Hobby is for non-commercial use; move to Pro for a commercial launch** | production traffic / commercial use |
| Upstash Redis | rate limiting | ~10k commands/day, 256 MB | sustained traffic |
| Resend | email OTP | 3,000 emails/month | auth volume |
| Vercel Blob | document storage | ~1 GB | document volume |
| PostHog | analytics | generous free tier | — |

## Quick start (new UAE database)

```bash
npm ci
cp .env.example .env.local       # fill in the NEW Neon + Resend + Blob + Upstash vars
npm run db:generate
npx prisma migrate deploy        # applies the UAE baseline (incl. pgvector block)
npm run db:seed                  # admin user + taxonomy (7 emirates) + corpus + embeddings
npm run dev                      # http://localhost:3000
```

After `migrate deploy`, also paste `prisma/setup.sql` into the Neon SQL editor once (idempotent mirror of the baseline's pgvector/constraint block — safe to run, and required if you used `db push` instead).

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Dev server / production build / production server |
| `npm run typecheck` / `lint` / `test` | TypeScript / ESLint / Vitest suite |
| `npm run check:guards` | Forbidden-pattern + legacy-market guard scan (must pass) |
| `npm run db:generate` / `db:push` / `db:migrate` / `db:deploy` | Prisma client / schema push / create migration / apply migrations |
| `npm run db:seed` | Seed admin, 7-emirate jurisdictions, practice areas, UAE corpus (+embeddings) |
| `npm run qa:scenarios` | Publish the 50 curated scenario Q&A (`data/qa-case-scenarios.ts`) as public editorial questions + answers on `/questions` (idempotent upsert; append `-- --dry-run` to validate without a DB) |
| `npm run corpus:ingest` | Re-ingest the UAE corpus from `data/uae-corpus.ts` + embeddings |
| `npm run corpus:verify` | Verify corpus counts + similarity |
| `npm run corpus:test-tools` | Integration smoke test for the UAE law tools (needs running server + seeded DB) |
| `npm run test:e2e` | Playwright booking tests (see below) |

## Implemented features

- **AI document analysis** (`/api/analyze`): PII redaction (UAE phone/Emirates ID/AE IBAN patterns) → pgvector RAG over the UAE corpus → Gemini tool loop (5 self-hosted UAE law tools) → citation/currency filter → atomic save with plan-entitlement enforcement.
- **AI legal intake** (`/intake`): structured fact extraction, targeted follow-ups, grounded analysis citing the UAE corpus, converts to a public question, private matter, or stays AI-only.
- **Public Q&A** (`/questions`): PII-redacted questions, lawyer answers (role-gated), voting, reporting, SEO + `QAPage` JSON-LD.
- **Lawyer directory & booking** (`/find-lawyer`, `/lawyers`): weighted matching (jurisdiction/practice/language/availability/reputation), verified-lawyer gates, availability calendars, paid consultations/appointments in **AED** via PayTabs/Telr (callback-verified) with a manual bank-transfer fallback.
- **Private matters, messaging, notifications, reviews, reputation** — as in the marketplace layer.
- **Contract generation** (`/contracts`): bilingual UAE-law templates (lease, employment, services, NDA, loan…). Leases note the local registration step (Ejari in Dubai / Tawtheeq in Abu Dhabi).
- **Voice concierge**: floating assistant, bilingual NLU + cloud STT/TTS (Gemini default; OpenAI/Groq/ElevenLabs/Azure `ar-AE` voices upgrade automatically), law-lookup tools over the UAE corpus.
- **Admin/RBAC**: staff roles + TOTP 2FA, payments operations, Q&A moderation, AI audit log, legal-corpus admin (import/edit), legal agreements with e-signature links.

**Taxonomy:** 28 practice areas; jurisdictions = UAE federal + the 7 emirates (`AE`, `AE-DU`, `AE-AZ`, `AE-SH`, `AE-AJ`, `AE-FU`, `AE-RK`, `AE-UQ`), seeded by `prisma/seed.ts`.

## UAE legal corpus & law tools

Self-hosted retrieval over the local `LegalCorpus` table — no external statute service. The five tools (Gemini declarations in `src/lib/legal-corpus/tool-declarations.ts`, implementation in `src/lib/legal-corpus/uae-law.ts`):

`search_uae_legislation` · `get_uae_provision` · `validate_uae_citation` · `check_uae_law_currency` · `build_uae_legal_stance`

API: `GET/POST /api/mcp/uae-law` (health/list/exists + tool execution). Example: `POST {"tool":"validate_uae_citation","args":{"citation":"المادة 29 من قانون تنظيم علاقات العمل الاتحادي"}}`.

**Sourcing policy (`data/uae-corpus.ts`):** federal entries are short Arabic excerpts summarising the official UAE Legislation Portal texts (article numbers/substance checked against those PDFs; effective dates and law numbers in `LAW_NUMBERS`/`LAW_EFFECTIVE_DATES`). The Arabic official text prevails — always surface `sourceUrl`. Dubai/Abu Dhabi local and personal-status entries are marked `verified: false` and must be re-verified against the emirate's official text before being quoted as verbatim law.

Primary federal laws seeded: Labour (33/2021), Civil Transactions (25/2025, effective 2026-06-01), Companies (32/2021), Evidence (35/2022), Civil Procedure (42/2022), Consumer Protection (15/2020), Traffic Regulation (14/2024), Personal Status (41/2024 + civil 41/2022), PDPL (45/2021), plus Dubai tenancy/Ejari and Abu Dhabi Tawtheeq/civil-marriage entries. To add a law: append entries to `data/uae-corpus.ts` (stable IDs), extend the maps, re-run `npm run corpus:ingest`, then `npm run corpus:test-tools`.

**Curated scenario Q&A (`data/qa-case-scenarios.ts`):** 50 public legal questions written as real-life case scenarios, each grounded in specific corpus article IDs (`retrievedSourceIds`) and covering every law section above. `npm run qa:scenarios` upserts them onto `/questions` through the shared publisher engine (`src/lib/legal/qa-publish.ts`, same engine as `npm run qa:publish`) as editorial questions with an editorial answer and article-level citations (official portal URL per cited article), and is safe to re-run. Both series are also published automatically by `npm run db:seed`. Guards in `tests/qa-scenarios.test.ts` pin the count, grounding, citation integrity (no invented article numbers) and PII-free Arabic content.

## Payments (AED)

- Provider: `PAYMENT_PROVIDER=paytabs` (default) or `telr`. Keys: `PAYTABS_PROFILE_ID`/`PAYTABS_SERVER_KEY` (UAE endpoint `https://secure.paytabs.com/payment/request`) or `TELR_STORE_ID`/`TELR_AUTH_KEY`.
- Flow: booking/consultation creates a `PENDING` payment with a local `PAY-…` reference → server creates a hosted checkout → gateway callback (`POST /api/payments/callback`, public but signature-verified: PayTabs HMAC-SHA256 over the raw body; Telr re-queried server-to-server) → idempotent `PAID` transition advancing the consultation/appointment.
- No keys configured → checkout returns null and the UI shows manual UAE bank-transfer instructions (`PAYMENT_BANK_IBAN`, beneficiary from `PAYMENT_MERCHANT_NAME`); admins confirm via the existing verify-payment actions (reason required, audit-logged).
- `CONSULTATION_PRICE` (AED, default 300) is env-driven; there is no statutory fee floor in the UAE build (see `src/lib/bar-fee-schedule.ts`).

## Tests

```bash
npm test            # Vitest (includes UAE fork guards + gateway signature tests)
npm run typecheck && npm run lint && npm run check:guards
```

E2E (Playwright, `e2e/`): needs a DB with schema applied + `ENABLE_TEST_LOGIN=true` locally only (**never** in production) and `npm run db:seed` equivalent fixtures via `scripts/seed-e2e.ts`. Bookings in e2e verify payment through the admin manual-verify path (`PAY-…` references).

## Project structure (abbreviated)

```
prisma/            schema.prisma · seed.ts (7 emirates + corpus) · setup.sql (manual mirror)
data/              uae-corpus.ts · qa-content.ts · services.ts
src/app/           pages (/app /attorney /admin /valet) + api/ routes (incl. api/mcp/uae-law, api/payments/*)
src/lib/           legal-corpus/ · payments/ (paytabs.ts telr.ts server.ts shared.ts) · money.ts (AED ×100)
                   concierge/ + voice-* · legal/ (pii) · contracts/ · i18n.ts
scripts/           ingest-laws · check-guards (legacy-pattern guard) · seed-e2e · deploy.*
tests/ · e2e/
```

## Legal notice

Content is general information about UAE law, not legal advice and not a law firm. Statute excerpts summarise official portal texts; the Arabic official text prevails. Service fees shown on the platform are platform settings agreed before purchase; government fees are paid directly to the competent authority. See `/legal/terms`, `/legal/privacy` (UAE PDPL 45/2021), `/legal/disclaimer`.
