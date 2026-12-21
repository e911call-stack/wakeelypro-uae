# UAE rebuild notes

What this fork is, what changed from the previous single-market deployment,
and what still needs a human with official sources before it is relied on.
(The previous market's name is intentionally not repeated here — a guard
scan forbids it; see `scripts/check-guards.sh`.)

## Scope of the rebuild

- **Market & law:** UAE only. Jurisdictions are federal UAE + the 7 emirates
  (seed codes `AE`, `AE-DU`, `AE-AZ`, `AE-SH`, `AE-AJ`, `AE-FU`, `AE-RK`,
  `AE-UQ`). All statutes, practice content, guides, Q&A and templates now
  reference UAE federal law (Labour 33/2021, Civil Transactions 25/2025,
  Companies 32/2021, Evidence 35/2022, Civil Procedure 42/2022, Consumer
  15/2020, Traffic 14/2024, Personal Status 41/2024 + civil 41/2022,
  PDPL 45/2021) plus Dubai (tenancy Law 26/2007, Ejari, Rental Committee)
  and Abu Dhabi (Tawtheeq, civil marriage Law 14/2021) local entries.
- **RAG / tools:** renamed to the UAE tool layer (`search_uae_legislation`
  etc., `/api/mcp/uae-law`), rebuilt corpus in `data/uae-corpus.ts`
  (~38 entries), new `jurisdictionCode` (`AE`/`AE-DU`/`AE-AZ`) end-to-end.
  Federal excerpts summarise UAE Legislation Portal PDFs checked
  2026-12-21; Dubai/Abu Dhabi and personal-status entries carry
  `metadata.verified: false` (see below).
- **Payments:** previous manual rail replaced by UAE gateways behind one
  interface — PayTabs (default, HMAC-verified callback) and Telr
  (server-to-server re-verification). Amounts are AED fils (×100);
  consultation default AED 300, env-driven, no statutory floor (the UAE
  has no published minimum-fee tariff, so the former bar-minimum floor
  and fee schedule were replaced with written-agreement guidance in
  `src/lib/bar-fee-schedule.ts`). Manual UAE bank-transfer fallback and
  admin verify (reason + audit log) retained.
- **Identity/PII/locale:** +971 phone validation, Emirates ID and AE IBAN
  redaction, `ar-AE` dates, `Asia/Dubai` wall-clock stamps and booking
  timezone, Azure `ar-AE` voices.
- **Database/repo:** fresh single UAE baseline migration
  (`20261221000000_baseline_uae`) schema-first (13 renamed/new columns:
  `paymentRef`, `provider`, `transferRef`, `jurisdictionCode`, AED
  defaults); history/migrations and all previous-market docs/data/images
  removed from the tree. New GitHub repo + new Neon DB on free tiers
  (runbook: `DEPLOYMENT.md`).
- **People:** the previous partner firm and its named attorneys were
  removed entirely (photos, hero slide, banner, directory block).
  `/partners` is now an onboarding page; profiles stay disabled
  (`PARTNER_ATTORNEYS_ENABLED=false`, empty roster) until a UAE-licensed
  attorney is licence-verified with written consent.

## Verification performed

- `npm run typecheck`, `npm test` (860+ tests incl. new
  `tests/payments-gateway.test.ts` and `tests/uae-fork-guards.test.ts`),
  `npm run lint` (0 errors), legacy-pattern guard scan clean.
- Statute facts (numbers, effective dates, article substance) checked
  against UAE Legislation Portal pages/PDFs; PayTabs signature scheme and
  UAE endpoint checked against official PayTabs docs; Telr flow checked
  against `docs.telr.com` (parameter names still to confirm with a live
  merchant account — see below).

## Still needs human verification (do not skip)

1. **Dubai/Abu Dhabi & personal-status corpus entries** are marked
   `verified: false`. Re-verify against official emirate texts
   (Dubai Law 26/2007 as amended, Ejari rules, Abu Dhabi Tawtheeq rules,
   Abu Dhabi civil-marriage law, Federal Decree-Laws 41/2024 & 41/2022
   articles) and flip the flag entry-by-entry as each is confirmed.
2. **Telr parameters**: confirm create-link field names with Telr merchant
   docs/account before enabling `PAYMENT_PROVIDER=telr` in production.
   (PayTabs can go live first; the interface makes them interchangeable.)
3. **Corpus expansion**: the seed corpus is a starter set (~38 chunks).
   Grow it law-by-law from portal PDFs via `data/uae-corpus.ts`, keeping
   `lawNumber` canonically formatted.
4. **Attorney licensing claims**: directory verification must check
   against the Ministry of Justice / competent emirate authority for each
   lawyer before the verified badge is relied on.
5. **Pricing**: AED 300 consultation default and plan prices are platform
   settings — review against your cost/positioning before launch.
6. **Legal review**: terms/privacy/disclaimer and all user-facing legal
   copy should get a final read by UAE counsel (PDPL 45/2021 alignment
   especially).
