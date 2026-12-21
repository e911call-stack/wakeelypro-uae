/**
 * Centralized AI Prompt Registry — Decision §5
 *
 * Single source of truth for every AI prompt used by the legal AI pipeline.
 * Each prompt has:
 *   - prompt_key      : stable identifier (e.g., "legal_answer_generator")
 *   - version         : semver-like string (e.g., "v1")
 *   - template        : the full prompt text (function or string)
 *   - model           : the model to use
 *   - temperature     : 0–1 sampling temperature
 *   - topP            : 0–1 nucleus sampling
 *   - maxOutputTokens: max output tokens
 *   - isActive        : only one version per prompt_key is active at a time
 *   - activatedAt     : when this version became active
 *   - notes           : human-readable change log
 *
 * Lookup contract:
 *   - getPrompt(key)              → returns the active version
 *   - getPrompt(key, version)     → returns a specific version (for audit/replay)
 *
 * Every AI legal operation MUST:
 *   1. Look up its prompt via getPrompt(...)
 *   2. Write the returned `key` and `version` to AIAnalysisLog.promptVersion
 *      (format: `${key}_${version}`, e.g., "legal_answer_generator_v1")
 *
 * Hard constraint #6: every AI legal operation must be auditable by
 * prompt key + version + model + knowledge/source version + timestamp
 * + relevant context.
 */

import "server-only";

// ----- Types -----

export interface PromptDefinition {
  /** Stable identifier, e.g., "legal_answer_generator". */
  key: string;
  /** Semver-like version string, e.g., "v1". */
  version: string;
  /** The full prompt text. */
  template: string;
  /** The model to use (e.g., "gemini-3.8-flash"). */
  model: string;
  /** Sampling temperature, 0–1. */
  temperature: number;
  /** Nucleus sampling parameter, 0–1. */
  topP: number;
  /** Maximum output tokens. */
  maxOutputTokens: number;
  /** Only one version per key is active at a time. */
  isActive: boolean;
  /** When this version became active. */
  activatedAt: Date;
  /** Human-readable change log. */
  notes?: string;
}

// ----- Registry -----

const DEFAULT_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.8-flash";
const ACTIVATED = new Date("2026-08-12T00:00:00Z");

/**
 * The registry. Add new prompts here. To bump a version:
 *   1. Add a new entry with `version: "v2"` and `isActive: true`.
 *   2. Set the old entry's `isActive: false`.
 *   3. Update the `notes` on the new entry explaining what changed.
 */
const REGISTRY: PromptDefinition[] = [
  // ── Knowledge Library: Question & Answer Generation ───────────────

  {
    key: "legal_question_generator",
    version: "v1",
    template: `أنت خبير قانوني متخصص في القانون الإماراتي.

المصدر القانوني: {{sourceTitle}}
{{#if articleNumber}}المادة: {{articleNumber}}{{/if}}

نص المادة:
{{sourceText}}

المطلوب:
1. أنشئ 3-5 أسئلة واقعية قد يطرحها المواطنون الجميع حول هذا النص القانوني.
2. يجب أن تكون الأسئلة بلغة طبيعية ومفهومة للجمهور.
3. لا تكتب أسئلة مثل "ماذا تقول المادة X؟" — بل أسئلة مثل "هل يمكن للمالك فسخ عقد الإيجار؟"
4. كل سؤال يجب أن يكون مستقلاً ومحدداً.
5. أجب بتنسيق JSON فقط: مصفوفة من النصوص.

الأسئلة:`,
    model: DEFAULT_MODEL,
    temperature: 0.4,
    topP: 0.9,
    maxOutputTokens: 2048,
    isActive: true,
    activatedAt: ACTIVATED,
    notes: "Initial version. Arabic-only; English variant composed inline by caller.",
  },
  {
    key: "legal_answer_generator",
    version: "v1",
    template: `أنت مساعد قانوني متخصص في القانون الإماراتي. مهمتك هي الإجابة على الأسئلة القانونية بناءً على المصادر القانونية المقدمة فقط.

**قواعد صارمة:**
- لا تخترع قواعد قانونية. إذا لم تكن المصادر كافية، قل ذلك بوضوح.
- لا تخلق يقيناً زائفاً.
- أجب بناءً على النصوص القانونية المقدمة فقط.
- إذا تعارضت المصادر، اذكر ذلك.

السؤال: {{questionText}}

المصادر القانونية المتاحة:
{{sourcesText}}

أجب بالتنسيق التالي (JSON):
{
  "shortAnswer": "إجابة موجزة (1-2 جملة)",
  "whatLawProvides": "شرح ما ينص عليه القانون",
  "exceptions": "الاستثناءات المهمة",
  "inPractice": "ما قد يعنيه ذلك عملياً",
  "relevantProvisions": "المواد القانونية ذات الصلة",
  "whenToSeekHelp": "متى يكون الاستعانة بمحامي مناسباً",
  "citations": [{"sourceName": "اسم القانون", "articleNumber": "رقم المادة", "excerpt": "نص مقتبس", "proposition": "الاقتراح القانوني المدعوم"}],
  "uncertaintyLevel": "CLEAR_LEGAL_RULE|FACT_DEPENDENT|INSUFFICIENT_SOURCE_INFO|CONFLICTING_SOURCES|REQUIRES_PROFESSIONAL_REVIEW",
  "confidence": 0.0-1.0
}

الإجابة (JSON فقط):`,
    model: DEFAULT_MODEL,
    temperature: 0.2,
    topP: 0.8,
    maxOutputTokens: 4096,
    isActive: true,
    activatedAt: ACTIVATED,
    notes: "Initial version. Bilingual: English variant composed inline by caller.",
  },
  {
    key: "legal_question_normalizer",
    version: "v1",
    template: `Normalize this Arabic legal question into a formal, clear version suitable for matching.
Original: {{rawQuestion}}

Respond in JSON: {"normalized": "..."}
Normalized:`,
    model: DEFAULT_MODEL,
    temperature: 0.0,
    topP: 0.7,
    maxOutputTokens: 1024,
    isActive: true,
    activatedAt: ACTIVATED,
    notes: "Initial version. Deterministic (temperature=0).",
  },

  // ── Legal Intake (extracted from src/lib/legal/intake.ts) ─────────

  {
    key: "legal_intake_extraction",
    version: "v1",
    template: "legal_intake_extraction_v1", // placeholder; the actual template lives in src/lib/legal/intake.ts
    model: DEFAULT_MODEL,
    temperature: 0.2,
    topP: 0.8,
    maxOutputTokens: 4096,
    isActive: true,
    activatedAt: ACTIVATED,
    notes: "Template is maintained in src/lib/legal/intake.ts until full migration. Version string only.",
  },
  {
    key: "legal_intake_final_analysis",
    version: "v1",
    template: "legal_intake_final_analysis_v1",
    model: DEFAULT_MODEL,
    temperature: 0.3,
    topP: 0.85,
    maxOutputTokens: 4096,
    isActive: true,
    activatedAt: ACTIVATED,
    notes: "Template is maintained in src/lib/legal/intake.ts until full migration. Version string only.",
  },

  // ── Document Analysis (extracted from src/lib/ai-gemini.ts) ────────

  {
    key: "legal_doc_analysis",
    version: "v1",
    template: "legal_doc_analysis_v1",
    model: DEFAULT_MODEL,
    temperature: 0.2,
    topP: 0.8,
    maxOutputTokens: 4096,
    isActive: true,
    activatedAt: ACTIVATED,
    notes: "Template is maintained in src/lib/ai-gemini.ts until full migration. Version string only.",
  },
];

// ----- Lookup -----

/**
 * Returns the active version of a prompt. If `version` is provided, returns that
 * specific version (for audit/replay). Throws if no match found.
 */
export function getPrompt(key: string, version?: string): PromptDefinition {
  const matches = REGISTRY.filter(
    (p) => p.key === key && (version ? p.version === version : p.isActive),
  );
  if (matches.length === 0) {
    throw new Error(
      `[prompt-registry] Prompt not found: key=${key}${version ? `, version=${version}` : " (active)"}`,
    );
  }
  return matches[0];
}

/**
 * Returns the audit-trail version string for a prompt, e.g., "legal_answer_generator_v1".
 * This is what gets written to AIAnalysisLog.promptVersion.
 */
export function getPromptVersionString(key: string, version?: string): string {
  const p = getPrompt(key, version);
  return `${p.key}_${p.version}`;
}

/**
 * Returns all registered prompts (for admin UI / debugging).
 */
export function listPrompts(): PromptDefinition[] {
  return REGISTRY.filter((p) => p.isActive);
}

// ----- Re-export for backwards compatibility with knowledge/types.ts -----

/**
 * The existing PROMPT_VERSIONS constant in src/lib/legal/knowledge/types.ts
 * is preserved for backwards compatibility. New code should use getPromptVersionString()
 * instead, which looks up the active version from this registry.
 */
export const PROMPT_VERSION_STRINGS = {
  QUESTION_GENERATOR: getPromptVersionString("legal_question_generator"),
  ANSWER_GENERATOR: getPromptVersionString("legal_answer_generator"),
  DUPLICATE_DETECTOR: "legal_duplicate_detector_v1", // not yet in registry; will be added when implemented
  QUESTION_NORMALIZER: getPromptVersionString("legal_question_normalizer"),
  RELATED_QUESTIONS: "legal_related_questions_v1", // not yet in registry
  QUALITY_CHECKER: "legal_quality_checker_v1", // not yet in registry
  PRACTICE_AREA_CLASSIFIER: "legal_practice_area_classifier_v1", // not yet in registry
  LEGAL_ISSUE_IDENTIFIER: "legal_issue_identifier_v1", // not yet in registry
  CITATION_EXTRACTOR: "legal_citation_extractor_v1", // not yet in registry
} as const;
