#!/usr/bin/env bash
# Decides whether `prisma migrate diff` output is acceptable.
#
# Usage: scripts/check-drift-output.sh <drift-file>
#
# Empty output = no drift, pass. Otherwise every line must be one of the
# KNOWN items in scripts/drift-known-items.txt (pgvector setup that Prisma 5.22
# cannot declare in schema.prisma yet). Any other difference fails.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
drift="${1:?usage: check-drift-output.sh <drift-file>}"
known="$here/drift-known-items.txt"

unexpected="$(grep -vxF -f "$known" "$drift" | grep -v '^[[:space:]]*$' || true)"
if [ -z "$(grep -v '^[[:space:]]*$' "$drift" || true)" ]; then
  echo "No drift — migrations and schema.prisma are in sync."
  exit 0
fi
if [ -z "$unexpected" ]; then
  echo "Only the known pgvector items differ (listed in scripts/drift-known-items.txt):"
  cat "$drift"
  exit 0
fi
echo "::error::Prisma drift detected that is NOT on the known list:"
echo "$unexpected"
echo "--- full output ---"
cat "$drift"
exit 1
