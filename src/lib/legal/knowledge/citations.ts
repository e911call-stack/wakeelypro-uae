/**
 * Citation Validation Service — Spec §22
 * 
 * Before publication, for every citation verify:
 * 1. source exists
 * 2. article exists
 * 3. article belongs to that source
 * 4. jurisdiction matches
 * 5. source version is known
 * 6. effective date is known where applicable
 * 7. cited text actually supports the proposition
 */

import "server-only";
import { prisma } from "../../db";
import type { CitationData, CitationValidationResult } from "./types";

/**
 * Validate a single citation against the database.
 * Spec §22: If validation fails → status = pending_review, do not auto-publish.
 */
export async function validateCitation(
  citation: CitationData,
  questionJurisdictionId?: string,
): Promise<CitationValidationResult> {
  const checks = {
    sourceExists: false,
    articleExists: false,
    articleBelongsToSource: false,
    jurisdictionMatches: true, // default true if no jurisdiction constraint
    sourceVersionKnown: false,
    effectiveDateKnown: false,
    textSupportsProposition: false, // requires AI validation
  };

  const warnings: string[] = [];

  // 1. Source exists
  if (citation.sourceId) {
    const source = await prisma.legalSource.findUnique({
      where: { id: citation.sourceId },
      select: { id: true, status: true, version: true, jurisdictionId: true, effectiveDate: true },
    });
    checks.sourceExists = !!source;
    if (!source) {
      warnings.push("المصدر القانوني غير موجود في قاعدة البيانات");
    } else {
      // 5. Source version known
      checks.sourceVersionKnown = !!source.version;
      if (!source.version) warnings.push("إصدار المصدر غير محدد");

      // 6. Effective date known
      checks.effectiveDateKnown = !!source.effectiveDate;
      if (!source.effectiveDate) warnings.push("تاريخ السريان غير محدد");

      // 4. Jurisdiction matches
      if (questionJurisdictionId && source.jurisdictionId) {
        checks.jurisdictionMatches = source.jurisdictionId === questionJurisdictionId;
        if (!checks.jurisdictionMatches) {
          warnings.push("اختلاف الاختصاص القضائي بين المصدر والسؤال");
        }
      }
    }
  } else {
    warnings.push("معرف المصدر غير محدد");
  }

  // 2 & 3. Article exists and belongs to source
  if (citation.sectionId) {
    const section = await prisma.legalSourceSection.findUnique({
      where: { id: citation.sectionId },
      select: { id: true, sourceId: true, text: true, status: true },
    });
    checks.articleExists = !!section;
    if (!section) {
      warnings.push("المادة/القسم غير موجود");
    } else if (citation.sourceId) {
      checks.articleBelongsToSource = section.sourceId === citation.sourceId;
      if (!checks.articleBelongsToSource) {
        warnings.push("المادة لا تنتمي للمصدر المحدد");
      }
    }

    // 7. Text supports proposition (basic check: does the excerpt exist in the section text?)
    if (section && citation.excerpt) {
      const cleanExcerpt = citation.excerpt.trim().slice(0, 100);
      const cleanText = section.text.trim();
      checks.textSupportsProposition = cleanText.includes(cleanExcerpt) ||
        cleanText.includes(cleanExcerpt.slice(0, 50));
      if (!checks.textSupportsProposition) {
        warnings.push("لا يمكن التحقق من أن النص المقتبس يدعم الاقتراح القانوني");
      }
    }
  } else {
    warnings.push("معرف المادة/القسم غير محدد");
  }

  const allPassed = Object.values(checks).every(Boolean);

  return {
    valid: allPassed,
    checks,
    warnings,
  };
}

/**
 * Validate all citations for an answer.
 * Returns overall validation result.
 */
export async function validateAllCitations(
  citations: CitationData[],
  questionJurisdictionId?: string,
): Promise<{ allValid: boolean; results: CitationValidationResult[] }> {
  const results = await Promise.all(
    citations.map((c) => validateCitation(c, questionJurisdictionId)),
  );
  return {
    allValid: results.every((r) => r.valid),
    results,
  };
}

/**
 * Create citation records in the database after validation.
 */
export async function createCitations(
  answerId: string,
  citations: CitationData[],
  validationResults: CitationValidationResult[],
): Promise<void> {
  const data = citations.map((c, i) => {
    const v = validationResults[i];
    return {
      answerId,
      sourceId: c.sourceId ?? null,
      sectionId: c.sectionId ?? null,
      excerpt: c.excerpt ?? null,
      proposition: c.proposition,
      jurisdictionId: c.jurisdictionId ?? null,
      sourceVersion: c.sourceVersion ?? null,
      effectiveDate: c.effectiveDate ? new Date(c.effectiveDate) : null,
      isValidated: v?.valid ?? false,
      validationNotes: v?.warnings.join("; ") ?? null,
    };
  });

  await prisma.answerCitation.createMany({ data });
}

/**
 * Get citations for an answer with full source/section details.
 */
export async function getAnswerCitations(answerId: string) {
  return prisma.answerCitation.findMany({
    where: { answerId },
    include: {
      source: { select: { id: true, title: true, titleEn: true, shortTitle: true, version: true, sourceUrl: true } },
      section: { select: { id: true, sectionNumber: true, articleNumber: true, heading: true, text: true } },
      jurisdiction: { select: { id: true, nameAr: true, nameEn: true, country: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Find Q&A answers that reference a specific source section.
 * Used by Spec §51 (Change Impact Analysis).
 */
export async function findAnswersCitingSection(sectionId: string) {
  return prisma.answerCitation.findMany({
    where: { sectionId },
    include: {
      answer: {
        include: {
          question: { select: { id: true, title: true, slug: true, status: true } },
        },
      },
    },
  });
}

/**
 * Find Q&A answers that reference a specific source.
 */
export async function findAnswersCitingSource(sourceId: string) {
  return prisma.answerCitation.findMany({
    where: { sourceId },
    include: {
      answer: {
        include: {
          question: { select: { id: true, title: true, slug: true, status: true } },
        },
      },
    },
  });
}
