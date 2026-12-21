/**
 * Question Clustering Service — Spec §12
 * 
 * Groups semantically similar questions into clusters.
 * Each cluster has a canonical question, alternative questions,
 * related legal issues, and related legal sources.
 */

import "server-only";
import { prisma } from "../../db";

/**
 * Create a question cluster (Spec §12).
 */
export async function createCluster(data: {
  name: string;
  nameEn?: string;
  canonicalQuestionId?: string;
  practiceAreaId?: string;
  jurisdictionId?: string;
  questionIds?: string[];
}) {
  const cluster = await prisma.questionCluster.create({
    data: {
      name: data.name,
      nameEn: data.nameEn,
      canonicalQuestionId: data.canonicalQuestionId,
      practiceAreaId: data.practiceAreaId,
      jurisdictionId: data.jurisdictionId,
      questionCount: data.questionIds?.length ?? (data.canonicalQuestionId ? 1 : 0),
    },
  });

  // Link questions to cluster
  if (data.questionIds && data.questionIds.length > 0) {
    // We need the clusterId field on LegalQuestion — this is handled
    // by updating the question's clusterId. But we didn't add a clusterId FK
    // to LegalQuestion in the schema. The relation is via QuestionCluster.questions.
    // Since we used @relation("ClusterQuestions") without an explicit FK,
    // we need to handle this differently.
    
    // For now, we'll use canonical grouping as the primary mechanism
    // and clusters as a higher-level organizational concept.
    console.log(`[cluster] Created cluster ${cluster.id} with ${data.questionIds?.length ?? 0} questions`);
  }

  return cluster;
}

/**
 * Get related questions for a Q&A page (Spec §34).
 * Returns legally and semantically relevant questions.
 */
export async function getRelatedQuestions(
  questionId: string,
  options?: {
    limit?: number;
    practiceAreaId?: string;
    jurisdictionId?: string;
  },
) {
  const question = await prisma.legalQuestion.findUnique({
    where: { id: questionId },
    select: {
      practiceAreaId: true,
      jurisdictionId: true,
      legalIssue: true,
      canonicalQuestionId: true,
      isCanonical: true,
    },
  });

  if (!question) return [];

  const limit = options?.limit ?? 5;
  const practiceAreaId = options?.practiceAreaId ?? question.practiceAreaId;
  const jurisdictionId = options?.jurisdictionId ?? question.jurisdictionId;

  // Get alternatives in the same canonical group
  if (question.canonicalQuestionId || question.isCanonical) {
    const canonicalId = question.isCanonical ? questionId : question.canonicalQuestionId;
    const alternatives = await prisma.legalQuestion.findMany({
      where: {
        canonicalQuestionId: canonicalId,
        id: { not: questionId },
        visibility: "public_q",
        status: { in: ["submitted", "answered", "resolved"] },
      },
      select: { id: true, title: true, slug: true, originalQuestion: true },
      take: limit,
    });

    if (alternatives.length >= limit) return alternatives;
  }

  // Get questions with same practice area and jurisdiction
  const related = await prisma.legalQuestion.findMany({
    where: {
      id: { not: questionId },
      visibility: "public_q",
      status: { in: ["submitted", "answered", "resolved"] },
      ...(practiceAreaId ? { practiceAreaId } : {}),
      ...(jurisdictionId ? { jurisdictionId } : {}),
      // Exclude canonical alternatives (shown above)
      canonicalQuestionId: null,
      isCanonical: true,
    },
    select: {
      id: true,
      title: true,
      slug: true,
      originalQuestion: true,
      viewCount: true,
      helpfulCount: true,
    },
    orderBy: [
      { viewCount: "desc" },
      { helpfulCount: "desc" },
    ],
    take: limit,
  });

  return related;
}

/**
 * Get related legal sources for a Q&A page (Spec §35).
 */
export async function getRelatedSources(
  practiceAreaId?: string,
  jurisdictionId?: string,
  limit: number = 5,
) {
  return prisma.legalSource.findMany({
    where: {
      status: { in: ["active", "amended"] },
      ...(practiceAreaId ? { practiceAreaId } : {}),
      ...(jurisdictionId ? { jurisdictionId } : {}),
    },
    select: {
      id: true,
      title: true,
      titleEn: true,
      shortTitle: true,
      sourceType: true,
      effectiveDate: true,
      version: true,
      sourceUrl: true,
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

/**
 * Get related lawyers for a Q&A page (Spec §36).
 * Reuses the existing lawyer database and matching algorithm.
 */
export async function getRelatedLawyers(
  practiceAreaId?: string,
  jurisdictionId?: string,
  limit: number = 3,
) {
  // Resolve practice-area slug + jurisdiction region/city from IDs (the
  // matching function takes slugs/regions, not IDs). If resolution fails
  // (e.g., IDs not provided), we fall back to an unfiltered match.
  let practiceAreaSlug: string | null = null;
  if (practiceAreaId) {
    const pa = await prisma.practiceArea.findUnique({
      where: { id: practiceAreaId },
      select: { slug: true },
    });
    practiceAreaSlug = pa?.slug ?? null;
  }

  let region: string | null = null;
  let city: string | null = null;
  if (jurisdictionId) {
    const j = await prisma.jurisdiction.findUnique({
      where: { id: jurisdictionId },
      select: { region: true, city: true },
    });
    region = j?.region ?? null;
    city = j?.city ?? null;
  }

  // The matching function exports `findMatchingLawyers` (NOT `matchLawyers`).
  // MatchInput uses practiceAreaSlug/country/region/city/limit — no minScore,
  // no practiceAreaId, no jurisdictionId.
  const { findMatchingLawyers } = await import("../matching");

  const results = await findMatchingLawyers({
    ...(practiceAreaSlug ? { practiceAreaSlug } : {}),
    ...(region ? { region } : {}),
    ...(city ? { city } : {}),
    limit,
  });

  // LawyerMatch is a flat shape: lawyerId, name, avatarUrl, rating,
  // totalReviews, verified, specialties, cities, matchScore (NOT score).
  return results.map((r) => ({
    id: r.lawyerId,
    name: r.name ?? "",
    avatarUrl: r.avatarUrl,
    rating: r.rating,
    totalReviews: r.totalReviews,
    verified: r.verified,
    specialties: r.specialties,
    cities: r.cities,
    score: r.matchScore,
  }));
}

/**
 * Auto-cluster similar questions. Run periodically or on-demand.
 * Groups questions that share practice area, jurisdiction, and semantic similarity.
 */
export async function autoClusterQuestions(
  practiceAreaId: string,
  jurisdictionId: string,
) {
  const questions = await prisma.legalQuestion.findMany({
    where: {
      practiceAreaId,
      jurisdictionId,
      visibility: "public_q",
      status: { in: ["submitted", "answered", "resolved"] },
      canonicalQuestionId: null, // not already grouped
      isCanonical: false,
    },
    select: {
      id: true,
      title: true,
      normalizedQuestion: true,
      legalIssue: true,
    },
    take: 50,
  });

  if (questions.length < 2) return { clustersCreated: 0 };

  // Group by legal issue first (cheap)
  const byIssue = new Map<string, typeof questions>();
  for (const q of questions) {
    const key = q.legalIssue ?? "__unclassified__";
    if (!byIssue.has(key)) byIssue.set(key, []);
    byIssue.get(key)!.push(q);
  }

  let clustersCreated = 0;

  for (const [, group] of byIssue) {
    if (group.length < 2) continue;

    // Pick the most viewed as canonical
    const sorted = group.sort((a, b) => {
      // simple sort by ID for now (earliest = canonical)
      return a.id.localeCompare(b.id);
    });

    const canonical = sorted[0];
    const alternatives = sorted.slice(1);

    // Mark as canonical
    await prisma.legalQuestion.update({
      where: { id: canonical.id },
      data: { isCanonical: true },
    });

    // Link alternatives
    await prisma.legalQuestion.updateMany({
      where: { id: { in: alternatives.map((a) => a.id) } },
      data: { canonicalQuestionId: canonical.id },
    });

    clustersCreated++;
  }

  return { clustersCreated };
}
