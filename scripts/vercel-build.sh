#!/bin/sh
# Vercel build entrypoint: apply pending DB migrations, then build the app.
# Committed to the repo so the logic is versioned and reviewable.
# vercel.json buildCommand = "sh scripts/vercel-build.sh"

echo "=============================================="
echo " STEP 1: Apply pending DB migrations"
echo "=============================================="

if [ -z "$DIRECT_URL" ]; then
  echo "MIGRATION SKIPPED: DIRECT_URL is not set in Vercel env vars."
  echo "Fix option A: Vercel > Settings > Environment Variables > add DIRECT_URL"
  echo "  (Neon DIRECT connection string, hostname WITHOUT -pooler), then Redeploy."
  echo "Fix option B: Neon console > your project > SQL Editor > run the pending"
  echo "  migration SQL manually (see DEPLOYMENT.md)."
else
  echo "Running: npx prisma migrate deploy"
  if npx prisma migrate deploy; then
    echo "MIGRATION STEP: OK - database is up to date."
  else
    echo "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
    echo "!! MIGRATION FAILED - see prisma output above         !!"
    echo "!! Deploy will continue, but apply the migration      !!"
    echo "!! manually so the app is fully functional:           !!"
    echo "!! Neon console > project > SQL Editor, run:          !!"
    echo '!!   ALTER TYPE "PaymentStatus" ADD VALUE IF NOT     !!'
    echo "!!   EXISTS 'REFUND_PENDING';                          !!"
    echo "!! (or paste the prisma error here into your chat     !!"
    echo "!!  with the assistant for a targeted fix)            !!"
    echo "!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!"
  fi
fi

# ONE-TIME corpus load. Runs only while the env var LOAD_CORPUS_ONCE=1 is set
# in Vercel. Remove that variable after the deploy that loads the corpus.
# Failures are reported but never fail the build.
echo "=============================================="
echo " STEP 1b: One-time corpus load (LOAD_CORPUS_ONCE)"
echo "=============================================="
if [ "$LOAD_CORPUS_ONCE" = "1" ]; then
  echo "Loading UAE law corpus with embeddings..."
  npx --yes tsx scripts/ingest-laws.ts || echo "!! CORPUS INGEST FAILED - see output above (build continues)"
  echo "Running seed (admin, emirates, practice areas)..."
  npx --yes tsx prisma/seed.ts || echo "!! SEED FAILED - see output above (build continues)"
else
  echo "Skipped (LOAD_CORPUS_ONCE is not set)."
fi

echo "=============================================="
echo " STEP 2: Build the app (npm run build)"
echo "=============================================="
npm run build
