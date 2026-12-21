/**
 * AI Legal Q&A Knowledge Library — Type definitions
 * Spec §§1-73
 */

import type { Language, QualityLevel, AnswerType, AnswerReviewStatus, UncertaintyLevel, QuestionSourceType, SourceStatus, GenerationJobStatus } from "@prisma/client";

// ----- Structured Answer (Spec §19) -----

export interface StructuredAnswer {
  shortAnswer: string;
  whatLawProvides: string;
  exceptions: string;
  inPractice: string;
  relevantProvisions: string;
  whenToSeekHelp: string;
}

// ----- Citation (Spec §20) -----

export interface CitationData {
  sourceId?: string;
  sectionId?: string;
  excerpt?: string;
  proposition: string;
  jurisdictionId?: string;
  sourceVersion?: string;
  effectiveDate?: string;
}

export interface CitationValidationResult {
  valid: boolean;
  checks: {
    sourceExists: boolean;
    articleExists: boolean;
    articleBelongsToSource: boolean;
    jurisdictionMatches: boolean;
    sourceVersionKnown: boolean;
    effectiveDateKnown: boolean;
    textSupportsProposition: boolean;
  };
  warnings: string[];
}

// ----- Question Normalization (Spec §11) -----

export interface NormalizationResult {
  original: string;
  normalized: string;
  language: Language;
}

// ----- Duplicate Detection (Spec §42) -----

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedQuestionId?: string;
  matchedQuestionSlug?: string;
  confidence: number; // 0-1
  matchType: "exact" | "keyword" | "semantic" | "none";
}

// ----- Canonical Question (Spec §10) -----

export interface CanonicalGroup {
  canonicalQuestion: {
    id: string;
    slug: string;
    title: string;
    originalQuestion: string;
  };
  alternatives: Array<{
    id: string;
    slug: string;
    title: string;
    originalQuestion: string;
  }>;
}

// ----- Question Cluster (Spec §12) -----

export interface QuestionClusterData {
  id: string;
  name: string;
  nameEn?: string;
  questionCount: number;
  canonicalQuestion?: {
    id: string;
    title: string;
    slug: string;
  };
}

// ----- AI Generation (Spec §15-16, 18) -----

export interface QAGenerationRequest {
  sourceId: string;
  sectionId?: string;
  jurisdictionId?: string;
  practiceAreaId?: string;
  language?: Language;
  maxQuestions?: number;
}

export interface QAGenerationResult {
  question: string;
  normalizedQuestion: string;
  answer: string;
  structuredAnswer: StructuredAnswer;
  citations: CitationData[];
  uncertaintyLevel: UncertaintyLevel;
  confidence: number;
}

// ----- Answer Generation (Spec §18) -----

export interface AnswerGenerationRequest {
  questionId: string;
  questionText: string;
  jurisdictionId?: string;
  practiceAreaId?: string;
  language?: Language;
  includeLawyerCommentary?: boolean;
}

// ----- Generation Job (Spec §46) -----

export interface GenerationJobSummary {
  id: string;
  sourceTitle: string;
  topic: string | null;
  proposedQuestion: string | null;
  status: GenerationJobStatus;
  qualityLevel: QualityLevel | null;
  reviewStatus: AnswerReviewStatus | null;
  createdAt: string;
}

// ----- Knowledge Gap (Spec §43) -----

export interface KnowledgeGapSummary {
  id: string;
  searchQuery: string;
  searchCount: number;
  status: string;
  practiceArea?: string;
  jurisdiction?: string;
  lastSearchedAt: string;
}

// ----- Quality Level Labels (Spec §29) -----

export const QUALITY_LEVEL_LABELS: Record<QualityLevel, { ar: string; en: string }> = {
  LEVEL_0: { ar: "تم إنشاؤه بالذكاء الاصطناعي", en: "AI Generated" },
  LEVEL_1: { ar: "ذكاء اصطناعي مع مصادر موثقة", en: "AI with Validated Citations" },
  LEVEL_2: { ar: "مراجعة تحريرية", en: "Editorially Reviewed" },
  LEVEL_3: { ar: "مراجعة محامي", en: "Lawyer Reviewed" },
  LEVEL_4: { ar: "مراجعة محامي وموافق على التشريعات الحالية", en: "Lawyer Reviewed & Legislation Verified" },
};

export const UNCERTAINTY_LABELS: Record<UncertaintyLevel, { ar: string; en: string }> = {
  CLEAR_LEGAL_RULE: { ar: "قاعدة قانونية واضحة", en: "Clear Legal Rule" },
  FACT_DEPENDENT: { ar: "يعتمد على الوقائع", en: "Fact-Dependent" },
  INSUFFICIENT_SOURCE_INFO: { ar: "معلومات مصدر غير كافية", en: "Insufficient Source Information" },
  CONFLICTING_SOURCES: { ar: "مصادر متعارضة", en: "Conflicting Sources" },
  REQUIRES_PROFESSIONAL_REVIEW: { ar: "يتطلب مراجعة مهنية", en: "Requires Professional Review" },
};

export const ANSWER_TYPE_LABELS: Record<AnswerType, { ar: string; en: string }> = {
  ai: { ar: "إجابة بالذكاء الاصطناعي", en: "AI Answer" },
  lawyer: { ar: "إجابة محامي", en: "Lawyer Answer" },
  hybrid: { ar: "ذكاء اصطناعي مع تعليق محامي", en: "AI + Lawyer Commentary" },
  editorial: { ar: "إجابة تحريرية", en: "Editorial Answer" },
};

export const REVIEW_STATUS_LABELS: Record<AnswerReviewStatus, { ar: string; en: string }> = {
  not_reviewed: { ar: "لم تُراجع", en: "Not Reviewed" },
  pending_review: { ar: "بانتظار المراجعة", en: "Pending Review" },
  reviewed: { ar: "تمت المراجعة", en: "Reviewed" },
  approved: { ar: "تمت الموافقة", en: "Approved" },
  rejected: { ar: "مرفوضة", en: "Rejected" },
  needs_revision: { ar: "تحتاج تعديل", en: "Needs Revision" },
};

// ----- Source Status Labels (Spec §6) -----

export const SOURCE_STATUS_LABELS: Record<SourceStatus, { ar: string; en: string }> = {
  draft: { ar: "مسودة", en: "Draft" },
  active: { ar: "ساري المفعول", en: "Active" },
  amended: { ar: "معدّل", en: "Amended" },
  superseded: { ar: "ملغى ومستبدل", en: "Superseded" },
  archived: { ar: "مؤرشف", en: "Archived" },
};

// ----- Question Source Type Labels (Spec §9) -----

export const QUESTION_SOURCE_LABELS: Record<QuestionSourceType, { ar: string; en: string }> = {
  ai_generated: { ar: "تم إنشاؤه بالذكاء الاصطناعي", en: "AI Generated" },
  user_submitted: { ar: "قدّمها مستخدم", en: "User Submitted" },
  lawyer_submitted: { ar: "قدّمها محامي", en: "Lawyer Submitted" },
  editorial: { ar: "تحريري", en: "Editorial" },
  imported: { ar: "مستورد", en: "Imported" },
};

// ----- Prompt Versions (Spec §49) -----

export const PROMPT_VERSIONS = {
  QUESTION_GENERATOR: "legal_question_generator_v1",
  ANSWER_GENERATOR: "legal_answer_generator_v1",
  DUPLICATE_DETECTOR: "legal_duplicate_detector_v1",
  QUESTION_NORMALIZER: "legal_question_normalizer_v1",
  RELATED_QUESTIONS: "legal_related_questions_v1",
  QUALITY_CHECKER: "legal_quality_checker_v1",
  PRACTICE_AREA_CLASSIFIER: "legal_practice_area_classifier_v1",
  LEGAL_ISSUE_IDENTIFIER: "legal_issue_identifier_v1",
  CITATION_EXTRACTOR: "legal_citation_extractor_v1",
} as const;

export type PromptVersionKey = keyof typeof PROMPT_VERSIONS;
