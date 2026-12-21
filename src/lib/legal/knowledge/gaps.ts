/**
 * Knowledge Gap Detection Service — Spec §43
 * 
 * Track questions users search for that cannot be adequately answered.
 * Allows the library to grow from actual user demand (Spec §43).
 */

import "server-only";
import { prisma } from "../../db";

/**
 * Record an unanswered search as a knowledge gap (Spec §43).
 */
export async function recordUnansweredSearch(data: {
  searchQuery: string;
  normalizedQuery?: string;
  jurisdictionId?: string;
  practiceAreaId?: string;
}) {
  // Try to find an existing gap with similar query
  const existing = await prisma.knowledgeGap.findFirst({
    where: {
      searchQuery: { contains: data.searchQuery.slice(0, 50) },
      status: "open",
      ...(data.jurisdictionId ? { jurisdictionId: data.jurisdictionId } : {}),
    },
  });

  if (existing) {
    // Increment count
    return prisma.knowledgeGap.update({
      where: { id: existing.id },
      data: {
        searchCount: { increment: 1 },
        lastSearchedAt: new Date(),
      },
    });
  }

  // Create new gap
  return prisma.knowledgeGap.create({
    data: {
      searchQuery: data.searchQuery,
      normalizedQuery: data.normalizedQuery,
      jurisdictionId: data.jurisdictionId,
      practiceAreaId: data.practiceAreaId,
      searchCount: 1,
      lastSearchedAt: new Date(),
    },
  });
}

/**
 * Get knowledge gaps ordered by search volume (Spec §44).
 */
export async function getKnowledgeGaps(options?: {
  status?: string;
  jurisdictionId?: string;
  practiceAreaId?: string;
  limit?: number;
  offset?: number;
}) {
  return prisma.knowledgeGap.findMany({
    where: {
      ...(options?.status ? { status: options.status } : {}),
      ...(options?.jurisdictionId ? { jurisdictionId: options.jurisdictionId } : {}),
      ...(options?.practiceAreaId ? { practiceAreaId: options.practiceAreaId } : {}),
    },
    include: {
      jurisdiction: { select: { nameAr: true, nameEn: true } },
      practiceArea: { select: { nameAr: true, nameEn: true } },
    },
    orderBy: { searchCount: "desc" },
    take: options?.limit ?? 20,
    skip: options?.offset ?? 0,
  });
}

/**
 * Mark a knowledge gap as covered (draft question created).
 */
export async function markGapAsDrafting(gapId: string, draftQuestionId?: string) {
  return prisma.knowledgeGap.update({
    where: { id: gapId },
    data: {
      status: "drafting",
      draftQuestionId,
    },
  });
}

/**
 * Record user feedback on a Q&A (Spec §45).
 */
export async function recordFeedback(data: {
  questionId: string;
  userId?: string;
  helpful: boolean;
  missingInfo?: string;
}) {
  // Prevent duplicate feedback from same user on same question
  if (data.userId) {
    const existing = await prisma.qAFeedback.findUnique({
      where: {
        questionId_userId: { questionId: data.questionId, userId: data.userId },
      },
    });

    if (existing) {
      // Update existing
      return prisma.qAFeedback.update({
        where: { id: existing.id },
        data: { helpful: data.helpful, missingInfo: data.missingInfo },
      });
    }
  }

  return prisma.qAFeedback.create({
    data: {
      questionId: data.questionId,
      userId: data.userId,
      helpful: data.helpful,
      missingInfo: data.missingInfo,
    },
  });
}

/**
 * Get feedback summary for a question.
 */
export async function getFeedbackSummary(questionId: string) {
 const [helpful, notHelpful] = await Promise.all([
    prisma.qAFeedback.count({ where: { questionId, helpful: true } }),
    prisma.qAFeedback.count({ where: { questionId, helpful: false } }),
  ]);

  const recentNegative = await prisma.qAFeedback.findMany({
    where: { questionId, helpful: false, missingInfo: { not: null } },
    select: { missingInfo: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  return {
    helpful,
    notHelpful,
    total: helpful + notHelpful,
    recentNegativeFeedback: recentNegative.map((f) => ({
      missingInfo: f.missingInfo,
      createdAt: f.createdAt,
    })),
  };
}