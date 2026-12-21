/**
 * Who may read a saved analysis? One rule, shared by the API route and the
 * server-rendered pages, so the two can never drift apart again.
 *
 * Pure function (no DB, no framework imports) so it is trivially unit-testable.
 * The DB lookup for "is this lawyer assigned?" lives in analysis-access.ts.
 *
 * Rule:
 *   - ADMIN                       -> always
 *   - the owner of the analysis   -> always
 *   - a LAWYER                    -> only when assigned (via a consultation)
 *   - everyone else               -> never
 */
export type AnalysisViewerRole = "CITIZEN" | "LAWYER" | "ADMIN";

export interface AnalysisAccessInput {
  /** The signed-in viewer. */
  userId: string;
  role: AnalysisViewerRole;
  /** The analysis owner (Analysis.userId). */
  ownerId?: string | null;
  /** True when the viewer is a lawyer assigned to a consultation on this analysis. */
  isAssignedLawyer: boolean;
}

export function decideAnalysisAccess(input: AnalysisAccessInput): boolean {
  if (input.role === "ADMIN") return true;
  if (input.ownerId && input.ownerId === input.userId) return true;
  return input.role === "LAWYER" && input.isAssignedLawyer;
}
