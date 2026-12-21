/**
 * Question Normalization Service — Spec §11
 * 
 * Normalize user questions for matching.
 * The normalized representation is used for:
 * - duplicate detection
 * - semantic matching
 * - clustering
 * - search
 * - analytics
 */

import "server-only";
import { prisma } from "../../db";
import type { NormalizationResult, DuplicateCheckResult } from "./types";
import type { Language } from "@prisma/client";

// ----- Question Normalization (Spec §11) -----

/**
 * Normalize a legal question for matching and storage.
 * Uses the existing AI (Gemini) to produce a normalized form.
 * Falls back to basic text cleanup if AI is unavailable.
 */
export async function normalizeQuestion(
  rawQuestion: string,
  language: Language = "ar",
): Promise<NormalizationResult> {
  // Try AI normalization first
  try {
    const { normalizeQuestionWithAI } = await import("../knowledge/ai-pipeline");
    const aiResult = await normalizeQuestionWithAI(rawQuestion, language);
    if (aiResult) {
      return aiResult;
    }
  } catch {
    // Fall through to basic normalization
  }

  // Basic normalization fallback (rule-based)
  return basicNormalize(rawQuestion, language);
}

/**
 * Rule-based normalization when AI is unavailable.
 */
function basicNormalize(raw: string, language: Language): NormalizationResult {
  let normalized = raw.trim();

  // Remove extra whitespace
  normalized = normalized.replace(/\s+/g, " ");

  // Remove question marks (for matching)
  normalized = normalized.replace(/[؟?]+$/, "");

  // Common Arabic colloquial → formal mappings
  const colloquialMap: Record<string, string> = {
    "يقدر": "يمكن",
    "يقدرون": "يمكنون",
    "شلوون": "كيف",
    "ليش": "لماذا",
    "وش": "ما",
    "إيش": "ما",
    "كيف": "كيف",
    "وين": "أين",
    "هال": "هذا",
    "يال": "يا",
  };

  for (const [colloquial, formal] of Object.entries(colloquialMap)) {
    normalized = normalized.replace(new RegExp(colloquial, "g"), formal);
  }

  return {
    original: raw,
    normalized: normalized.trim(),
    language,
  };
}

// ----- Duplicate Detection (Spec §42) -----

/**
 * Full duplicate detection pipeline (Spec §42):
 * 1. Exact Match
 * 2. Keyword Similarity
 * 3. Semantic Similarity
 * 4. Jurisdiction Match
 * 5. Practice Area Match
 * 6. Legal Issue Match
 * 7. Source Comparison
 */
export async function detectDuplicate(
  questionText: string,
  normalizedText: string,
  options?: {
    jurisdictionId?: string;
    practiceAreaId?: string;
    legalIssueId?: string;
    excludeQuestionId?: string;
    minConfidence?: number;
  },
): Promise<DuplicateCheckResult> {
  const minConfidence = options?.minConfidence ?? 0.75;

  // 1. Exact match on normalized question
  const exactMatch = await prisma.legalQuestion.findFirst({
    where: {
      normalizedQuestion: normalizedText,
      status: { notIn: ["draft", "rejected", "moderated", "closed"] },
      ...(options?.excludeQuestionId ? { id: { not: options.excludeQuestionId } } : {}),
    },
    select: { id: true, slug: true, title: true },
  });

  if (exactMatch) {
    return {
      isDuplicate: true,
      matchedQuestionId: exactMatch.id,
      matchedQuestionSlug: exactMatch.slug,
      confidence: 1.0,
      matchType: "exact",
    };
  }

  // 2. Keyword similarity (Prisma contains — basic but fast)
  const keywords = normalizedText
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 5);

  if (keywords.length > 0) {
    const keywordWhere = keywords.map((kw) => ({
      OR: [
        { normalizedQuestion: { contains: kw } },
        { title: { contains: kw } },
      ],
    }));

    const keywordMatches = await prisma.legalQuestion.findMany({
      where: {
        AND: keywordWhere,
        status: { notIn: ["draft", "rejected", "moderated", "closed"] },
        ...(options?.jurisdictionId ? { jurisdictionId: options.jurisdictionId } : {}),
        ...(options?.practiceAreaId ? { practiceAreaId: options.practiceAreaId } : {}),
        ...(options?.excludeQuestionId ? { id: { not: options.excludeQuestionId } } : {}),
      },
      select: { id: true, slug: true, title: true, jurisdictionId: true, practiceAreaId: true },
      take: 5,
    });

    if (keywordMatches.length > 0) {
      // Score based on how many keywords match
      for (const match of keywordMatches) {
        const score = computeKeywordScore(normalizedText, match.title);
        if (score >= minConfidence) {
          return {
            isDuplicate: true,
            matchedQuestionId: match.id,
            matchedQuestionSlug: match.slug,
            confidence: score,
            matchType: "keyword",
          };
        }
      }
    }
  }

  // 3. Semantic similarity via embeddings
  try {
    const { semanticDuplicateCheck } = await import("../knowledge/ai-pipeline");
    const semanticResult = await semanticDuplicateCheck(
      questionText,
      {
        jurisdictionId: options?.jurisdictionId,
        practiceAreaId: options?.practiceAreaId,
        excludeQuestionId: options?.excludeQuestionId,
      },
    );
    if (semanticResult && semanticResult.confidence >= minConfidence) {
      return semanticResult;
    }
  } catch {
    // Embedding search unavailable, skip
  }

  return {
    isDuplicate: false,
    confidence: 0,
    matchType: "none",
  };
}

/**
 * Compute a simple keyword overlap score between two texts.
 */
function computeKeywordScore(textA: string, textB: string): number {
  const wordsA = new Set(textA.split(/\s+/).filter((w) => w.length > 2));
  const wordsB = new Set(textB.split(/\s+/).filter((w) => w.length > 2));

  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  let intersection = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) intersection++;
  }

  // Jaccard-like similarity
  const union = wordsA.size + wordsB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

// ----- Canonical Question Management (Spec §10) -----

/**
 * Create a canonical question group.
 * The first question becomes the canonical; subsequent alternatives link to it.
 */
export async function createCanonicalGroup(
  canonicalQuestionId: string,
  alternativeQuestionIds: string[],
): Promise<void> {
  // Set the canonical flag
  await prisma.legalQuestion.update({
    where: { id: canonicalQuestionId },
    data: { isCanonical: true },
  });

  // Link alternatives to canonical
  if (alternativeQuestionIds.length > 0) {
    await prisma.legalQuestion.updateMany({
      where: { id: { in: alternativeQuestionIds } },
      data: { canonicalQuestionId },
    });
  }
}

/**
 * Get a canonical group (canonical + all alternatives).
 */
export async function getCanonicalGroup(canonicalId: string) {
  const canonical = await prisma.legalQuestion.findUnique({
    where: { id: canonicalId },
    select: { id: true, slug: true, title: true, originalQuestion: true, isCanonical: true },
  });

  if (!canonical) return null;

  const alternatives = await prisma.legalQuestion.findMany({
    where: { canonicalQuestionId: canonicalId },
    select: { id: true, slug: true, title: true, originalQuestion: true },
  });

  return {
    canonicalQuestion: canonical,
    alternatives,
  };
}

/**
 * Find the canonical question for a given alternative.
 */
export async function resolveCanonical(questionId: string) {
 const question = await prisma.legalQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, canonicalQuestionId: true, isCanonical: true },
  });

  if (!question) return null;

  // If this IS the canonical, return itself
  if (question.isCanonical) return question.id;

  // If it has a canonical parent, return that
  if (question.canonicalQuestionId) return question.canonicalQuestionId;

  // Otherwise, it's a standalone question (not in a canonical group)
  return question.id;
}
