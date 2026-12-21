/**
 * AI Legal Q&A Knowledge Library — Public API
 * Spec §§1-73
 *
 * This module provides the core knowledge library services.
 * Import from '@/lib/legal/knowledge' to use any function.
 */

// Types
export * from "./types";

// Citation system (Spec §20-22)
export {
  validateCitation,
  validateAllCitations,
  createCitations,
  getAnswerCitations,
  findAnswersCitingSection,
  findAnswersCitingSource,
} from "./citations";

// Question normalization & duplicate detection (Spec §11, 42)
export {
  normalizeQuestion,
  detectDuplicate,
  createCanonicalGroup,
  getCanonicalGroup,
  resolveCanonical,
} from "./normalization";

// Clustering & related content (Spec §12, 34-36)
export {
  createCluster,
  getRelatedQuestions,
  getRelatedSources,
  getRelatedLawyers,
  autoClusterQuestions,
} from "./clustering";

// AI generation pipeline (Spec §15-19, 23-24)
export {
  generateQuestionsFromSource,
  generateGroundedAnswer,
  executeGenerationJob,
  normalizeQuestionWithAI,
} from "./ai-pipeline";

// Knowledge gaps (Spec §43-45)
export {
  recordUnansweredSearch,
  getKnowledgeGaps,
  markGapAsDrafting,
  recordFeedback,
  getFeedbackSummary,
} from "./gaps";

// Change impact analysis (Spec §51)
export {
  analyzeChangeImpact,
  getPendingImpacts,
  resolveImpact,
} from "./change-impact";
