/**
 * Shared types for the self-hosted UAE law tool layer.
 *
 * These types are deliberately framework-agnostic (no Next.js / Fetch types)
 * so the adapter can be reused from API routes, server actions, scripts, and
 * the Gemini tool-execution loop without import cycles.
 */

export type LegalCorpusStatus =
  | "in_force"
  | "amended"
  | "repealed"
  | "superseded";

export type LawType =
  | "rental"
  | "labor"
  | "traffic"
  | "consumer"
  | "family"
  | "civil"
  | "constitutional"
  | "social"
  | "commercial"
  | "criminal";

/** A single provision row, normalised for tool output. */
export interface Provision {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  /** Jurisdiction scope: "AE" federal, "AE-DU" Dubai, "AE-AZ" Abu Dhabi. */
  jurisdictionCode?: string;
  /** Official law number in canonical "number/year" form, e.g. "33/2021". */
  lawNumber: string | null;
  lawType: string;
  articleNumber: string | null;
  title: string | null;
  content: string;
  status: LegalCorpusStatus;
  effectiveFrom: string | null;   // ISO date string
  effectiveTo: string | null;
  amendedBy: string | null;
  supersededBy: string | null;
  sourceUrl: string | null;
  lastCheckedAt: string | null;
  updatedAt: string;
  /**
   * Human-verification flag from row metadata (`metadata.verified`):
   * true = checked against the official text, false = explicitly NOT yet
   * verified, null = no verification recorded (bulk/crawled rows).
   */
  verified: boolean | null;
}

export interface SearchResult {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  /** Jurisdiction scope: "AE" federal, "AE-DU" Dubai, "AE-AZ" Abu Dhabi. */
  jurisdictionCode?: string;
  /** Official law number in canonical "number/year" form, e.g. "33/2021". */
  lawNumber: string | null;
  lawType: string;
  articleNumber: string | null;
  title: string | null;
  content: string;
  status: LegalCorpusStatus;
  /** Hybrid score — similarity (vector) or text rank, 0..1. */
  score: number;
  sourceUrl: string | null;
  effectiveFrom: string | null;
  /** See Provision.verified. */
  verified: boolean | null;
}

export interface CurrencyReport {
  lawName: string;
  articleNumber: string | null;
  status: LegalCorpusStatus;
  isCurrent: boolean;
  amendedBy: string | null;
  supersededBy: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  lastCheckedAt: string | null;
  warnings: string[];
  /** Stable, human-readable message in Arabic (RTL-friendly). */
  messageAr: string;
  /** Stable, human-readable message in English. */
  messageEn: string;
}

export interface CitationValidation {
  citation: string;
  exists: boolean;
  lawName: string | null;
  articleNumber: string | null;
  status: LegalCorpusStatus | null;
  isCurrent: boolean;
  warnings: string[];
  messageAr: string;
  messageEn: string;
  matchedProvision: Provision | null;
}

export interface LegalStance {
  question: string;
  stanceAr: string;
  stanceEn: string;
  grounding: Array<{
    lawName: string;
    articleNumber: string | null;
    excerpt: string;
    status: LegalCorpusStatus;
    sourceUrl: string | null;
  }>;
  caveats: string[];
  confidence: "low" | "medium" | "high";
}

/** Names of the five tools exposed to Gemini / the API. */
export const UAE_LAW_TOOL_NAMES = [
  "search_uae_legislation",
  "get_uae_provision",
  "validate_uae_citation",
  "check_uae_law_currency",
  "build_uae_legal_stance",
] as const;

export type UaeLawToolName = (typeof UAE_LAW_TOOL_NAMES)[number];

export type { JurisdictionCode } from "../admin/legal-corpus-shared";
