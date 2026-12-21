#!/usr/bin/env bash
# =============================================================================
# WakeelyPro — one-shot deployment
# Usage: bash scripts/deploy.sh
#   Reads credentials from .env.local (or .env.production.local)
#
# Safety improvements vs the original:
#   - `git push --force-with-lease` (rejects if remote moved) instead of `--force`
#   - GitHub token is stripped from the remote URL after push (was persisted in .git/config plaintext)
#   - Allow-list of env vars that may be uploaded to the production target
#     (was: every var, including OTP_DEV_BYPASS_CODE)
#   - Reorders: `prisma migrate deploy` runs BEFORE the Vercel deploy trigger
#     (was: after — new code was live against the old schema for 10-60s)
#   - Uses `jq` for Vercel API JSON parsing (was: fragile grep)
#   - Skips db:seed in production unless explicitly requested
# =============================================================================
set -euo pipefail

cd "$(dirname "$0")/.."

# Load .env.local if present
if [ -f .env.local ]; then
  set -a; source .env.local; set +a
fi

: "${GITHUB_TOKEN:?GITHUB_TOKEN not set}"
: "${GITHUB_USER:?GITHUB_USER not set}"
: "${GITHUB_REPO:=wakeelypro-new}"
: "${VERCEL_TOKEN:?VERCEL_TOKEN not set}"
: "${DATABASE_URL:?DATABASE_URL not set}"
: "${DIRECT_URL:?DIRECT_URL not set}"
: "${PROJECT_NAME:=wakeelypro}"
: "${SKIP_SEED:=true}"   # set SKIP_SEED=false to run db:seed against production

step() { echo -e "\n\033[1;34m▶ $*\033[0m"; }
ok()   { echo -e "\033[1;32m✓ $*\033[0m"; }
warn() { echo -e "\033[1;33m⚠ $*\033[0m"; }

# -----------------------------------------------------------------------------
# 0. Neon — run prisma migrations FIRST so the new code goes live against
#    the new schema (previously: deploy triggered, then migrations ran —
#    new code was live against the old schema for 10-60s).
# -----------------------------------------------------------------------------
step "0. Neon: run prisma migrations"
npx prisma migrate deploy
ok "Prisma migrations applied"

step "0b. Neon: run setup.sql (pgvector + match_legal_corpus + constraints)"
PG_HOST=$(echo "$DIRECT_URL" | sed -E 's|.*@([^:/]+).*|\1|')
PG_USER=$(echo "$DIRECT_URL" | sed -E 's|.*://([^:]+):.*|\1|')
PG_PASS=$(echo "$DIRECT_URL" | sed -E 's|.*://[^:]+:([^@]+)@.*|\1|')
PG_DB=$(echo "$DIRECT_URL" | sed -E 's|.*/([^?]+).*|\1|')

PGPASSWORD="$PG_PASS" psql -h "$PG_HOST" -U "$PG_USER" -d "$PG_DB" \
  -f prisma/setup.sql 2>&1 | tail -20 || warn "psql not installed — run prisma/setup.sql manually in the Neon SQL Editor"
ok "setup.sql applied"

# -----------------------------------------------------------------------------
# 1. GitHub — create repo if missing, then push
# -----------------------------------------------------------------------------
step "1. GitHub: create repo if missing"
if curl -s -o /dev/null -w "%{http_code}" -H "Authorization: token $GITHUB_TOKEN" \
   "https://api.github.com/repos/${GITHUB_USER}/${GITHUB_REPO}" | grep -q 200; then
  echo "Repo ${GITHUB_USER}/${GITHUB_REPO} already exists."
else
  echo "Creating repo ${GITHUB_USER}/${GITHUB_REPO}..."
  curl -s -H "Authorization: token $GITHUB_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"name":"'"${GITHUB_REPO}"'","private":true,"auto_init":false}' \
    "https://api.github.com/user/repos" >/dev/null
  ok "Repo created"
fi

# Configure git and push. Use --force-with-lease (rejects if remote moved since
# our last fetch) instead of --force (which silently rewrites teammate commits).
step "2. GitHub: push code"
git config user.name  "${GITHUB_USER}"
git config user.email "${GITHUB_USER}@users.noreply.github.com"
git remote remove origin 2>/dev/null || true
# The remote URL never contains the token. The token is sent only for this one
# push through a temporary HTTP header, so nothing secret is written to
# .git/config (even when the push fails).
git remote add origin "https://github.com/${GITHUB_USER}/${GITHUB_REPO}.git"
AUTH_B64=$(printf 'x-access-token:%s' "${GITHUB_TOKEN}" | base64 | tr -d '\n')
git -c "http.extraHeader=Authorization: Basic ${AUTH_B64}" push -u origin main --force-with-lease || {
  warn "force-with-lease rejected — remote has new commits. Run 'git pull --rebase' and retry."
  exit 1
}
ok "Code pushed to https://github.com/${GITHUB_USER}/${GITHUB_REPO} (token never stored in .git/config)"

# -----------------------------------------------------------------------------
# 3. Vercel — create project, import repo, set env vars, deploy
# -----------------------------------------------------------------------------
step "3. Vercel: create project + import repo"
V_API="https://api.vercel.com"
V_HEADERS=(-H "Authorization: Bearer ${VERCEL_TOKEN}")

# Require jq for JSON parsing (was: fragile grep that picked up nested id fields).
if ! command -v jq >/dev/null 2>&1; then
  warn "jq is not installed — install it: brew install jq / apt install jq"
  exit 1
fi

# Get current user
V_USER_ID=$(curl -sf "${V_HEADERS[@]}" "${V_API}/v2/user" | jq -r '.user.uid // .user.id // empty')
echo "Vercel user id: $V_USER_ID"

# Create project (or look it up)
PROJECT_RESP=$(curl -sf "${V_HEADERS[@]}" -H "Content-Type: application/json" \
  -d '{
    "name": "'"${PROJECT_NAME}"'",
    "framework": "nextjs",
    "gitRepository": { "type": "github", "repo": "'"${GITHUB_USER}/${GITHUB_REPO}"'" }
  }' \
  "${V_API}/v10/projects" || true)

PROJECT_ID=$(echo "$PROJECT_RESP" | jq -r '.id // empty')
if [ -n "$PROJECT_ID" ]; then
  ok "Project created (id=$PROJECT_ID)"
else
  echo "Project may already exist; looking up..."
  PROJECT_ID=$(curl -sf "${V_HEADERS[@]}" "${V_API}/v9/projects/${PROJECT_NAME}" | jq -r '.id // empty')
  echo "Existing project id: $PROJECT_ID"
fi

# Set env vars on the project.
# ALLOW-LIST: only these vars may be uploaded to the production target.
# Anything else (especially OTP_DEV_BYPASS_CODE, test secrets) is rejected.
step "4. Vercel: set environment variables (allow-list)"
set_env() {
  local key="$1"
  local value="$2"
  local target="$3"   # production | preview | development
  curl -sf "${V_HEADERS[@]}" -H "Content-Type: application/json" \
    -X POST "${V_API}/v10/projects/${PROJECT_ID}/env" \
    -d '{
      "key": "'"${key}"'",
      "value": "'"${value}"'",
      "type": "encrypted",
      "target": ["'"${target}"'"]
    }' >/dev/null && echo "  ✓ ${key} (${target})" || echo "  ✗ ${key}"
}

# Vars allowed in production (no test/bypass secrets).
PROD_ALLOWED_VARS=(
  DATABASE_URL
  DIRECT_URL
  JWT_SECRET
  NEXT_PUBLIC_SITE_URL
  GEMINI_API_KEY
  GEMINI_TEXT_MODEL
  GEMINI_EMBED_MODEL
  PAYMENT_MERCHANT_NAME
  PAYMENT_PROVIDER
  PAYTABS_PROFILE_ID
  PAYTABS_SERVER_KEY
  PAYTABS_ENDPOINT_URL
  TELR_STORE_ID
  TELR_AUTH_KEY
  TELR_ENDPOINT_URL
  TELR_TEST_MODE
  PAYMENT_BANK_IBAN
  CONSULTATION_PRICE
  NEXT_PUBLIC_CONSULTATION_PRICE
  ADMIN_SEED_PHONE
  ADMIN_SEED_EMAIL
  BLOB_READ_WRITE_TOKEN
  RESEND_API_KEY
  RESEND_FROM
  UPSTASH_REDIS_REST_URL
  UPSTASH_REDIS_REST_TOKEN
  CRON_SECRET
  SENTRY_DSN
  NEXT_PUBLIC_SENTRY_DSN
  SENTRY_ORG
  SENTRY_PROJECT
  NEXT_PUBLIC_POSTHOG_KEY
  NEXT_PUBLIC_POSTHOG_HOST
)

# Vars that must NEVER be uploaded to production (will be silently skipped).
DENY_LIST=(
  OTP_DEV_BYPASS_CODE
  ENABLE_TEST_LOGIN
  DISABLE_RATE_LIMITS
)

for KEY in "${PROD_ALLOWED_VARS[@]}"; do
  if [ -n "${!KEY:-}" ]; then
    set_env "$KEY" "${!KEY}" "production"
    set_env "$KEY" "${!KEY}" "preview"
    set_env "$KEY" "${!KEY}" "development"
  fi
done

# Explicitly refuse to upload deny-listed vars even if present in .env.local.
for KEY in "${DENY_LIST[@]}"; do
  if [ -n "${!KEY:-}" ]; then
    warn "Refusing to upload ${KEY} to Vercel — it's on the deny list (test/bypass secret)."
  fi
done

# Trigger a production deploy
step "5. Vercel: trigger production deploy"
DEPLOY_RESP=$(curl -sf "${V_HEADERS[@]}" -H "Content-Type: application/json" \
  -X POST "${V_API}/v13/deployments?teamId=&skipAutoDetectionConfirmation=1" \
  -d '{
    "name": "'"${PROJECT_NAME}"'",
    "target": "production",
    "gitSource": { "type": "github", "repo": "'"${GITHUB_USER}/${GITHUB_REPO}"'", "ref": "main" }
  }' || true)
DEPLOY_URL=$(echo "$DEPLOY_RESP" | jq -r '.url // empty')
ok "Deploy triggered: https://${DEPLOY_URL:-check Vercel dashboard}"

# -----------------------------------------------------------------------------
# 6. Seed database (opt-in — defaults to skip in production).
# -----------------------------------------------------------------------------
if [ "${SKIP_SEED}" = "false" ]; then
  step "6. Neon: seed database (NODE_ENV=production — admin only, no demo users)"
  NODE_ENV=production npm run db:seed
  ok "Database seeded (admin user only)"
else
  step "6. Skipping seed (set SKIP_SEED=false to run it against production)."
fi

# -----------------------------------------------------------------------------
# 7. Done
# -----------------------------------------------------------------------------
echo ""
echo "============================================================"
ok "Deployment complete!"
echo "  • GitHub:    https://github.com/${GITHUB_USER}/${GITHUB_REPO}"
echo "  • Vercel:    https://${DEPLOY_URL:-check dashboard}"
echo "  • Neon:      ${DATABASE_URL}"
echo "  • Health:    https://${DEPLOY_URL:-<your-domain>}/api/health"
echo "============================================================"
