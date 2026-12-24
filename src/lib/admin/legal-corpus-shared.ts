/**
 * Shared constants for the legal corpus admin module.
 *
 * This file is safe to import from BOTH server and client components —
 * it has no "server-only" guard. The query helpers live in
 * src/lib/admin/legal-corpus.ts (server-only), but these constants
 * (law types, statuses) are also needed by client-side forms.
 */

export const LAW_TYPES = [
  "labor", "rental", "civil", "traffic", "consumer",
  "family", "constitutional", "commercial", "social","criminal",
] as const;

export const CORPUS_STATUSES = ["in_force", "amended", "repealed", "superseded"] as const;

/** Jurisdiction codes carrying corpus rows: federal + the 7 emirates (seeded taxonomy). */
export const JURISDICTION_CODES = [
  "AE", "AE-DU", "AE-AZ", "AE-SH", "AE-AJ", "AE-FU", "AE-RK", "AE-UQ",
] as const;

export type JurisdictionCode = (typeof JURISDICTION_CODES)[number];

export function isJurisdictionCode(v: string): v is JurisdictionCode {
  return (JURISDICTION_CODES as readonly string[]).includes(v);
}

export type LawType = (typeof LAW_TYPES)[number];
export type CorpusStatus = (typeof CORPUS_STATUSES)[number];
