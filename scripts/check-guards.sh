#!/usr/bin/env bash
# scripts/check-guards.sh
#
# Hard guard: prevents regressions of the post-Supabase/OAuth refactor.
# Fails if any forbidden pattern is found in source files. The guard is
# intentionally blind to:
#   - MIGRATION_NOTES.md, worklog.md  (historical write-ups)
#   - bun.lock, package-lock.json    (transitive deps mention oauth via next-auth)
#   - this script itself              (would self-trigger otherwise)
#
# Forbidden patterns (case-insensitive):
#   - the S-word (the old DB provider we removed)
#   - signInWithOAuth / signInWithIdp (OAuth entry points)
#   - legacy previous-market artefacts (UAE fork guard, see below)

set -euo pipefail
cd "$(git rev-parse --show-toplevel 2>/dev/null || echo .)"

FORBIDDEN_PATTERNS='supabase|signInWithOAuth|signInWithIdp'

# Files / dirs we DO NOT scan (historical / unavoidable mentions are OK there).
EXCLUDES=(
  -e '^MIGRATION_NOTES\.md$'
  -e '^worklog\.md$'
  -e '^bun\.lock$'
  -e '^package-lock\.json$'
  -e '^\.git/'
  -e '^node_modules/'
  -e '^scripts/check-guards\.sh$'   # self
  # The Neon migration drops the old Supabase-specific column + index by name.
  # Those identifiers MUST appear in the DROP statements. Excluding the file
  # keeps the guard meaningful for new code without false-positiving on DDL.
  -e '^prisma/migrations/20260830000000_neon_email_otp/migration\.sql$'
)

# Gather candidate files (git-tracked, excluding the list above).
# Use unquoted ${EXCLUDES[@]} so each -e pattern becomes a separate arg.
mapfile -t FILES < <(git ls-files 2>/dev/null | grep -Ev "${EXCLUDES[@]}" || true)

# Restrict to source-touching paths.
mapfile -t FILES < <(printf '%s\n' "${FILES[@]}" | grep -E '^(src/|prisma/|scripts/|instrumentation\.ts|next\.config\.mjs|\.env\.example|.*\.md$|.*/.*\.(ts|tsx|mjs|js|jsx|sql|sh|ps1)$)' || true)

if [ "${#FILES[@]}" -eq 0 ]; then
  echo "[guards] no tracked files to scan — skipping."
  exit 0
fi

# Grep for forbidden patterns (case-insensitive).
RAW_HITS=$(grep -rniE "$FORBIDDEN_PATTERNS" "${FILES[@]}" 2>/dev/null || true)

# Filter out NEGATIVE assertions — tests that assert the pattern is ABSENT
# (e.g. `expect(configSource).not.toContain("supabase.co")`) are guards
# themselves, not regressions. Only flag lines that don't opt out explicitly.
HITS=$(printf '%s\n' "$RAW_HITS" | grep -vE 'not\.toContain|not\.toMatch|does not include|# guards-ok' || true)

if [ -n "$HITS" ]; then
  echo "[guards] FAIL — forbidden patterns found:"
  echo "$HITS"
  echo ""
  echo "Historical references should live ONLY in MIGRATION_NOTES.md or"
  echo "worklog.md. Other mentions must be scrubbed — see MIGRATION_NOTES.md"
  echo "for context."
  exit 1
fi

# ── UAE fork guard ────────────────────────────────────────────────────────
# This deployment is UAE-only. The previous market's name, payment rail,
# currency, phone prefix, locale and law numbers must never reappear in
# src/, data/, prisma/, scripts/, tests/ or e2e/. (This script is already
# excluded from the scan above, so the patterns below cannot self-trigger;
# tests/uae-fork-guards.test.ts builds its probe strings by concatenation
# for the same reason.)
LEGACY_PATTERNS='jordan|الأردن|أردني|الأردني|الأردنية|cliq|\+962|ar-JO|Asia/Amman|43/1976|8/1996|11/1994|15/2019|7/2017'

RAW_LEGACY=$(grep -rniE "$LEGACY_PATTERNS" "${FILES[@]}" 2>/dev/null || true)
LEGACY_HITS=$(printf '%s\n' "$RAW_LEGACY" | grep -vE 'not\.toContain|not\.toMatch|does not include|# guards-ok' || true)

if [ -n "$LEGACY_HITS" ]; then
  echo "[guards] FAIL — legacy previous-market patterns found (UAE-only deployment):"
  echo "$LEGACY_HITS"
  exit 1
fi

echo "[guards] OK — source is clean of forbidden patterns."
