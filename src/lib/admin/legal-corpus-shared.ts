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

export type LawType = (typeof LAW_TYPES)[number];
export type CorpusStatus = (typeof CORPUS_STATUSES)[number];
