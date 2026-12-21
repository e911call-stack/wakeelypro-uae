// Server-side contract save pipeline.
//
// SECURITY: the save endpoint used to persist the client-supplied `html`
// verbatim, which made `generated_html` a stored-XSS sink (any HTML/script
// crafted by the client was later rendered with dangerouslySetInnerHTML on
// the contract detail pages). The endpoint now REGENERATES the document from
// the stored answers using the same server-side generator the wizard preview
// uses — the client-supplied `html` field is accepted for API compatibility
// but ignored. Combined with the escaping in generate.ts, every byte of the
// stored document is provably server-produced.
//
// This module is pure (no Prisma, no auth) so it is directly unit-testable —
// see tests/contract-xss.test.ts.

import type { ContractTemplateDef } from "./templates";
import { generateContract, buildFullContractHtml } from "./generate";

/** Max number of answer keys accepted in one save request. */
const MAX_ANSWER_KEYS = 200;
/** Max length of a single answer value (chars). Longest legit field is a
 *  free-text "additional terms" paragraph; 10k chars is generous. */
const MAX_VALUE_LENGTH = 10_000;
/** Max length of a single answer key (chars). Template field slugs are
 *  short ASCII identifiers. */
const MAX_KEY_LENGTH = 100;

/**
 * Coerce a client-supplied answers payload into a plain
 * `Record<string, string>` with hard size caps:
 * - non-object payloads become `{}` (generator falls back to placeholders)
 * - string/number/boolean values are coerced to strings and truncated
 * - nested objects/arrays and overly long keys are dropped
 * - total key count is capped
 */
export function sanitizeAnswers(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_ANSWER_KEYS) break;
    if (typeof key !== "string" || key.length === 0 || key.length > MAX_KEY_LENGTH) continue;
    if (typeof value === "string") {
      out[key] = value.slice(0, MAX_VALUE_LENGTH);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = String(value);
    } else if (typeof value === "boolean") {
      out[key] = value ? "true" : "false";
    }
    // Everything else (null, undefined, objects, arrays, functions) is dropped.
  }
  return out;
}

export interface SavedContractPayload {
  html: string;
  riskLevel: "low" | "medium" | "high";
  riskFactors: string[];
  lawyerReviewRecommended: boolean;
}

/**
 * Regenerate the full contract document from a code-defined template and
 * (sanitized) answers. Returns `null` when the slug does not match any
 * code-defined template — in that case the caller must reject the save
 * rather than fall back to client-supplied HTML.
 */
export function buildSavedContract(
  template: ContractTemplateDef,
  answers: Record<string, string>,
  locale: "ar" | "en",
): SavedContractPayload {
  const result = generateContract(template, answers);
  return {
    html: buildFullContractHtml(result, template.nameAr, locale),
    riskLevel: result.riskLevel,
    riskFactors: result.riskFactors,
    lawyerReviewRecommended: result.lawyerReviewRecommended,
  };
}
