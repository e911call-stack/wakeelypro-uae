import "server-only";
import { prisma } from "./db";
import {
  decideAnalysisAccess,
  type AnalysisViewerRole,
} from "./analysis-access-rules";

/**
 * Server-side check: may this signed-in user read this analysis?
 *
 * Used by BOTH the API route (/api/analyses/[id]) and the pages that render an
 * analysis (/analyses/[id], /lawyers/[id]?fromAnalysis=...). Callers should
 * answer "not found" (404) — never "forbidden" — when this returns false, so
 * the existence of someone else's analysis is not confirmed.
 */
export async function canAccessAnalysis(
  userId: string,
  role: AnalysisViewerRole,
  analysis: { id?: string; userId?: string | null },
): Promise<boolean> {
  let isAssignedLawyer = false;

  // Only hit the DB when the answer could actually depend on it.
  const isOwner = !!analysis.userId && analysis.userId === userId;
  if (role === "LAWYER" && !isOwner && analysis.id) {
    const profile = await prisma.lawyerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (profile) {
      const assigned = await prisma.consultation.findFirst({
        where: { analysisId: analysis.id, lawyerId: profile.id },
        select: { id: true },
      });
      isAssignedLawyer = !!assigned;
    }
  }

  return decideAnalysisAccess({
    userId,
    role,
    ownerId: analysis.userId ?? null,
    isAssignedLawyer,
  });
}
