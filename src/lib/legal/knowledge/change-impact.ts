/**
 * Change Impact Analysis — Spec §51
 * 
 * When a legal source changes:
 *   Changed Article → Find linked Q&A → Mark REVIEW_REQUIRED →
 *   Notify administrator → Regenerate drafts if requested →
 *   Review → Publish
 */

import "server-only";
import { prisma } from "../../db";
import { findAnswersCitingSource, findAnswersCitingSection } from "./citations";

/**
 * Analyze the impact of a legal source change (Spec §51).
 * Creates a SourceChangeImpact record and marks affected Q&A.
 */
export async function analyzeChangeImpact(data: {
  sourceId: string;
  sectionId?: string;
  changeType: "amendment" | "repeal" | "superseded";
  changeDescription?: string;
}) {
  // Find all answers citing this source/section
  const affectedCitations = data.sectionId
    ? await findAnswersCitingSection(data.sectionId)
    : await findAnswersCitingSource(data.sourceId);

  const affectedQuestionIds = [
    ...new Set(
      affectedCitations
        .map((c) => c.answer?.question?.id)
        .filter(Boolean) as string[],
    ),
  ];

  // Create impact record
  const impact = await prisma.sourceChangeImpact.create({
    data: {
      sourceId: data.sourceId,
      sectionId: data.sectionId ?? null,
      changeType: data.changeType,
      changeDescription: data.changeDescription,
      affectedQuestionIds,
      status: "pending_review",
    },
  });

  // Mark affected Q&A as needing review
  if (affectedQuestionIds.length > 0) {
    await prisma.legalQuestion.updateMany({
      where: { id: { in: affectedQuestionIds } },
      data: { status: "draft" }, // reset to draft for re-review
    });

    // Also mark the answers
    const affectedAnswerIds = affectedCitations.map((c) => c.answerId);
    await prisma.legalAnswer.updateMany({
      where: { id: { in: affectedAnswerIds } },
      data: {
        reviewStatus: "needs_revision",
        qualityLevel: "LEVEL_0", // downgrade quality
      },
    });
  }

  // Update source status
  if (data.changeType === "amendment") {
    await prisma.legalSource.update({
      where: { id: data.sourceId },
      data: { status: "amended" },
    });
  } else if (data.changeType === "superseded") {
    await prisma.legalSource.update({
      where: { id: data.sourceId },
      data: { status: "superseded" },
    });
  }

  return {
    impactId: impact.id,
    affectedQuestionCount: affectedQuestionIds.length,
    affectedQuestions: affectedQuestionIds,
  };
}

/**
 * Get all pending change impacts.
 */
export async function getPendingImpacts() {
  return prisma.sourceChangeImpact.findMany({
    where: { status: "pending_review" },
    include: {
      source: { select: { id: true, title: true, titleEn: true, sourceType: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
}

/**
 * Resolve a change impact (after Q&A has been reviewed and updated).
 */
export async function resolveImpact(impactId: string, resolvedById: string) {
  return prisma.sourceChangeImpact.update({
    where: { id: impactId },
    data: { status: "resolved", resolvedById },
  });
}
