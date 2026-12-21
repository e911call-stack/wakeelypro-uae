# CLAUDE.md — rules for AI agents working in this repo

WakeelyPro UAE is a fresh UAE-only deployment (Next.js 15 on Vercel + Neon).
It is **not** the previous market's codebase rebranded in place: UAE corpus,
AED payments (PayTabs/Telr), 7-emirate jurisdictions, UAE PII patterns. Read
this file, then `AI_CONTEXT.md` ("Ground rules" and "Do not touch") before
editing anything. See `UAE_REBUILD_NOTES.md` for what the fork changed and
what still needs human verification.

## Before you change code
1. Find the existing behaviour and the tests that cover it (`tests/`). Know what you are changing.
2. Do not touch the items in AI_CONTEXT.md "Do not touch without understanding" unless the task is explicitly about them. Each one fixed a real production incident.
3. Authorization failures return **404, not 403**, for object access (see `analysis-access-rules.ts`).
4. Keep Arabic and English structurally identical in any i18n change.
5. **UAE-only means UAE-only.** No legacy-market names, currencies, phone
   prefixes, locales, law numbers or payment brands anywhere — enforced by
   `scripts/check-guards.sh` (legacy scan) and `tests/uae-fork-guards.test.ts`.
   Do not add them back, even in comments or examples. Use UAE examples
   (Labour 33/2021 Art. 29, Civil 25/2025 Art. 685, +971, ar-AE, Asia/Dubai).

## Before you commit (all must pass)
```
npm run typecheck
npm test
npm run lint        # 0 errors required; warnings must not increase
npm run check:guards
```
Run `npm run build` too when you touch routes, middleware, or config.

## Regression rules
- **Every bug fix ships with a regression test** that fails on the old code and passes on the new code. Confirm this by reverting the fix locally once. See `tests/regression-guards.test.ts` for the pattern.
- **Never delete, skip, or weaken a test** to make a build pass. If a test encodes superseded behaviour (e.g. previous-market scales/fees), say so in the PR and get the owner to agree before changing it.
- **Never loosen** a CSP directive, auth check, rate limit, signature verification, or validation schema without an explicit request in the task.
- **Do not add public endpoints** that return internal state (schema, counts, errors, user data). The payment callback/return routes are the standing exception: public by necessity, signature-verified, and they return no internal state — say why in a comment if you add another.
- Do not reintroduce dev-only bypasses (`EMAIL_DEV_BYPASS`, `ENABLE_TEST_LOGIN`) into any path reachable in production.
- Do not commit secrets. Use `.env.example` for names only.

## Delivery
- Work on a branch and open a pull request where the repo process requires it. Never push directly to a production branch without the owner's go-ahead.
- Keep PRs small: one fix or one feature each, with the test in the same PR.
- The owner does not use a terminal. Provide changes as a complete ZIP of the changed files (plus a patch file) when asked, and describe the change in plain language.
