/**
 * True when Prisma reports a missing table/column (P2021/P2022).
 * Happens on preview deployments whose branched database predates the
 * legal-agreements migration. Admin pages catch this and render a clear
 * "migration needed" notice instead of crashing into the error boundary.
 * Pure + client-safe so it can be unit-tested without a database.
 */
export function isMissingTableError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === "P2021" || code === "P2022") return true;
  const msg = e instanceof Error ? e.message : "";
  return /LegalAgreement\w*.*does not exist|relation .*legalagreement.* does not exist/i.test(msg);
}
