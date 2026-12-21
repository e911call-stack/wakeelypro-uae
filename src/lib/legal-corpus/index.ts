import "server-only";

/**
 * Public surface of the self-hosted UAE law tool layer.
 *
 * Import paths:
 *   import {
 *     searchLegislation,
 *     getProvision,
 *     validateCitation,
 *     checkCurrency,
 *     buildLegalStance,
 *   } from "@/lib/legal-corpus";
 *
 * Future jurisdictions (UAE, Saudi) should expose the same five functions
 * from `@/lib/legal-corpus/<jurisdiction>` so the downstream API + Gemini
 * tool loop can be parametric on jurisdiction.
 */

export {
  searchLegislation,
  getProvision,
  validateCitation,
  checkCurrency,
  buildLegalStance,
  getCorpusHealth,
  listCorpus,
  checkExists,
  detectMigrationStatus,
  parseArticleNumber,
} from "./uae-law";

export type {
  CorpusHealth,
  CorpusListItem,
  ExistsReport,
  MigrationStatus,
} from "./uae-law";

export type {
  Provision,
  SearchResult,
  CurrencyReport,
  CitationValidation,
  LegalStance,
  LegalCorpusStatus,
  LawType,
  UaeLawToolName,
} from "./types";

export { UAE_LAW_TOOL_NAMES } from "./types";

export {
  LegalToolError,
  okResult,
  errResult,
} from "./errors";

export { extractLawNumber, isCanonicalLawNumber, normalizeArabicDigits } from "./law-number";

export type { Result, LegalToolErrorKind } from "./errors";
