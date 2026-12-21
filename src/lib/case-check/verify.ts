/**
 * Citation verifier for "check my case" (pure, no I/O).
 *
 * The model is never allowed to name a law or article itself. It can only
 * refer to sources that the retrieval step returned, by their short id
 * (S1, S2, …). This module keeps a claim only if at least one of its source
 * ids exists in the retrieved set, and copies the law name and article from
 * the retrieved record — never from the model's text.
 *
 * A claim with no valid source is dropped and reported, so nothing unsourced
 * can be shown or spoken.
 */

export interface RetrievedSource {
  id: string; // "S1", "S2", …
  lawName: string;
  articleNumber: string | null;
  status: string; // in_force | amended | repealed | superseded
}

export interface RawClaim {
  statement: string;
  sourceIds: string[];
  confidence: "low" | "medium";
  missingEvidence: string[];
}

export interface VerifiedClaim {
  statement: string;
  citations: Array<{ lawName: string; articleNumber: string | null; status: string }>;
  confidence: "low" | "medium";
  missingEvidence: string[];
  /** True when any cited provision is not plainly in force. */
  needsStatusCheck: boolean;
}

export interface DroppedClaim {
  statement: string;
  reason: "no_retrieved_source";
}

export interface VerifyResult {
  kept: VerifiedClaim[];
  dropped: DroppedClaim[];
}

const MAX_STATEMENT = 600;
const MAX_CLAIMS = 12;

export function verifyClaims(claims: RawClaim[], sources: RetrievedSource[]): VerifyResult {
  const byId = new Map(sources.map((s) => [s.id.toUpperCase(), s]));
  const kept: VerifiedClaim[] = [];
  const dropped: DroppedClaim[] = [];

  for (const claim of claims.slice(0, MAX_CLAIMS)) {
    const statement = claim.statement.trim().slice(0, MAX_STATEMENT);
    if (!statement) continue;

    const cited = [...new Set(claim.sourceIds.map((id) => id.trim().toUpperCase()))]
      .map((id) => byId.get(id))
      .filter((s): s is RetrievedSource => Boolean(s));

    if (cited.length === 0) {
      dropped.push({ statement, reason: "no_retrieved_source" });
      continue;
    }

    kept.push({
      statement,
      citations: cited.map((s) => ({
        lawName: s.lawName,
        articleNumber: s.articleNumber,
        status: s.status,
      })),
      confidence: claim.confidence === "medium" ? "medium" : "low",
      missingEvidence: claim.missingEvidence
        .map((m) => m.trim().slice(0, 200))
        .filter(Boolean)
        .slice(0, 6),
      needsStatusCheck: cited.some((s) => s.status !== "in_force"),
    });
  }

  return { kept, dropped };
}

/**
 * Parses the model's JSON reply defensively. Returns [] for anything that is
 * not the expected shape, so a malformed answer simply yields no claims.
 */
export function parseRawClaims(text: string): RawClaim[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return [];
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  const issues = (data as { issues?: unknown })?.issues;
  if (!Array.isArray(issues)) return [];

  const out: RawClaim[] = [];
  for (const item of issues) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    if (typeof o.statement !== "string") continue;
    const sourceIds = Array.isArray(o.sourceIds)
      ? o.sourceIds.filter((x): x is string => typeof x === "string")
      : [];
    const missingEvidence = Array.isArray(o.missingEvidence)
      ? o.missingEvidence.filter((x): x is string => typeof x === "string")
      : [];
    out.push({
      statement: o.statement,
      sourceIds,
      confidence: o.confidence === "medium" ? "medium" : "low",
      missingEvidence,
    });
  }
  return out;
}
