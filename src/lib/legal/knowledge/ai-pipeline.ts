/**
 * AI Q&A Generation Pipeline — Spec §§15-18, 23, 24
 * 
 * Core pipeline:
 *   Legal Source → Article Extraction → Topic Classification →
 *   Practice Area Classification → Legal Issue Identification →
 *   Question Generation → Duplicate Detection → Canonicalization →
 *   Answer Generation → Citation Validation → Quality Validation →
 *   Review → Publication
 *
 * CRITICAL (Spec §23): If the retrieved sources do not establish the answer,
 * do NOT invent the answer. Instead explain insufficiency.
 *
 * AI generation must run as background jobs (Spec §16).
 * Do NOT perform large-scale generation during a normal HTTP request.
 */

import "server-only";
import {prisma} from "../../db";
import type {StructuredAnswer, CitationData, NormalizationResult, DuplicateCheckResult} from "./types";
import type {Language, UncertaintyLevel} from "@prisma/client";
import {validateAllCitations} from "./citations";
import {generateEmbedding} from "../../ai-gemini";
import {getPromptVersionString} from "../../ai/prompts/registry";

// ----- AI Provider Abstraction (Spec §48) -----

const AI_PROVIDER = "google"; // current provider
const AI_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.8-flash";

// ----- AI Audit Log Helper (Decision §5.3) -----

/**
 * Write an AIAnalysisLog row for auditability (hard constraint #6).
 * Best-effort: never throws, never blocks the caller.
 *
 * Captures: promptKey + version (combined as "key_version"), model,
 * retrieved source IDs, response excerpt, confidence, safety flags,
 * latency, and contextual user/matter/intake/question IDs.
 */
interface AuditLogContext {
  userId?: string;
  intakeId?: string;
  questionId?: string;
  matterId?: string;
  promptKey: string; // e.g., "legal_answer_generator"
  inputSummary?: string;
  retrievedSourceIds?: string[];
  responseExcerpt?: string;
  confidence?: number;
  safetyFlags?: string[];
  latencyMs?: number;
}

async function writeAIAnalysisLog(ctx: AuditLogContext): Promise<void> {
  try {
    const promptVersionString = getPromptVersionString(ctx.promptKey);
    await prisma.aIAnalysisLog.create({
      data: {
        userId: ctx.userId ?? null,
        matterId: ctx.matterId ?? null,
        intakeId: ctx.intakeId ?? null,
        questionId: ctx.questionId ?? null,
        promptVersion: promptVersionString,
        model: AI_MODEL,
        inputSummary: (ctx.inputSummary ?? "").slice(0, 4000) || null,
        // We store the source IDs as strings; if none, an empty array.
        sourceIds: ctx.retrievedSourceIds ?? [],
        response: ctx.responseExcerpt ? ctx.responseExcerpt.slice(0, 8000) : null,
        confidence: ctx.confidence ?? null,
        safetyFlags: ctx.safetyFlags ?? [],
        latencyMs: ctx.latencyMs ?? null,
        // retrievedSources is a Json? field — store the same source IDs as
        // an array of strings for backwards compat with the intake path.
        retrievedSources: ctx.retrievedSourceIds ?? [],
      },
    });
  } catch (e) {
    // Audit logging must never break the AI pipeline.
    console.warn(
      "[ai-pipeline] failed to write AIAnalysisLog:",
      e instanceof Error ? e.message : String(e),
    );
  }
}

// ----- Hallucination Control Helper (Decision §5.5) -----

/**
 * Best-effort resolution of LLM-emitted citations to LegalSource/LegalSourceSection IDs,
 * followed by validation via citations.ts:validateAllCitations.
 *
 * Returns the citations (with sourceId/sectionId populated where resolvable) and a
 * list of safety flags. Unverified citations get an "unverified_citation" flag.
 */
async function validateAndEnrichCitations(
  rawCitations: Array<{
    sourceName?: string;
    articleNumber?: string;
    excerpt?: string;
    proposition: string;
  }>,
  questionJurisdictionId?: string,
): Promise<{ citations: CitationData[]; safetyFlags: string[] }> {
  const safetyFlags: string[] = [];
  const enriched: CitationData[] = [];

  for (const c of rawCitations) {
    const citation: CitationData = {
      proposition: c.proposition || "",
      excerpt: c.excerpt,
    };

    // Try to resolve sourceId by name (case-insensitive, Arabic or English).
    if (c.sourceName) {
      try {
        const source = await prisma.legalSource.findFirst({
          where: {
            OR: [
              { title: { equals: c.sourceName } },
              { titleEn: { equals: c.sourceName } },
              { title: { contains: c.sourceName } },
              { titleEn: { contains: c.sourceName } },
            ],
          },
          select: { id: true, version: true, effectiveDate: true, jurisdictionId: true },
        });
        if (source) {
          citation.sourceId = source.id;
          citation.sourceVersion = source.version ?? undefined;
          citation.effectiveDate = source.effectiveDate?.toISOString();
          // Don't override an explicit jurisdictionId if the caller set one.
          citation.jurisdictionId = citation.jurisdictionId ?? source.jurisdictionId ?? undefined;
        } else {
          safetyFlags.push("unverified_citation");
        }
      } catch {
        safetyFlags.push("unverified_citation");
      }
    }

    // Try to resolve sectionId by article number within the resolved source.
    if (citation.sourceId && c.articleNumber) {
      try {
        const section = await prisma.legalSourceSection.findFirst({
          where: {
            sourceId: citation.sourceId,
            OR: [
              { articleNumber: c.articleNumber },
              { articleNumber: { contains: c.articleNumber } },
            ],
          },
          select: { id: true },
        });
        if (section) {
          citation.sectionId = section.id;
        }
      } catch {
        // Non-fatal: we leave sectionId undefined.
      }
    }

    enriched.push(citation);
  }

  // Run the 7-point validation on all resolved citations.
  if (enriched.length > 0) {
    try {
      const validation = await validateAllCitations(enriched, questionJurisdictionId);
      const unverifiedCount = validation.results.filter((r) => !r.valid).length;
      if (unverifiedCount > 0) {
        safetyFlags.push(`unverified_citations:${unverifiedCount}`);
      }
    } catch {
      // Validation failed entirely — flag as unverified but don't block.
      safetyFlags.push("citation_validation_failed");
    }
  }

  return { citations: enriched, safetyFlags };
}

// ----- Question Generation (Spec §15) -----

/**
 * Generate natural legal questions from a legal source section.
 * Spec §15: Generate questions ordinary people may ask, NOT "What does Article X say?"
 *
 * MUST run as a background job (Spec §16).
 */
export async function generateQuestionsFromSource(
  sourceText: string,
  sourceTitle: string,
  articleNumber?: string,
  language: Language = "ar",
): Promise<string[]> {
  const prompt = language === "ar"
    ? `أنت خبير قانوني متخصص في القانون الإماراتي.

المصدر القانوني: ${sourceTitle}
${articleNumber ? `المادة: ${articleNumber}` : ""}

نص المادة:
${sourceText}

المطلوب:
1. أنشئ 3-5 أسئلة واقعية قد يطرحها المواطنون الجميع حول هذا النص القانوني.
2. يجب أن تكون الأسئلة بلغة طبيعية ومفهومة للجمهور.
3. لا تكتب أسئلة مثل "ماذا تقول المادة X؟" — بل أسئلة مثل "هل يمكن للمالك فسخ عقد الإيجار؟"
4. كل سؤال يجب أن يكون مستقلاً ومحدداً.
5. أجب بتنسيق JSON فقط: مصفوفة من النصوص.

الأسئلة:`
    : `You are a legal expert specializing in UAE law.

Legal Source: ${sourceTitle}
${articleNumber ? `Article: ${articleNumber}` : ""}

Article Text:
${sourceText}

Required:
1. Generate 3-5 realistic questions that ordinary UAE citizens might ask about this legal provision.
2. Questions should be in natural, accessible language.
3. Do NOT generate questions like "What does Article X say?" — instead generate questions like "Can a landlord terminate a lease early?"
4. Each question should be self-contained and specific.
5. Respond in JSON format only: an array of strings.

Questions:`;

  const startedAt = Date.now();
  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return [];

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: AI_MODEL });
    const result = await model.generateContent(prompt);
    const text = result.response.text();

    // Parse JSON from response
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const questions = JSON.parse(jsonMatch[0]) as string[];
    const filtered = questions.filter((q) => q.trim().length > 10);

    // Audit log (best-effort)
    await writeAIAnalysisLog({
      promptKey: "legal_question_generator",
      inputSummary: `sourceTitle=${sourceTitle}; articleNumber=${articleNumber ?? "n/a"}; lang=${language}`,
      responseExcerpt: JSON.stringify(filtered).slice(0, 2000),
      latencyMs: Date.now() - startedAt,
      safetyFlags: filtered.length === 0 ? ["no_questions_generated"] : [],
    });

    return filtered;
  } catch (error) {
    console.error("[knowledge] question generation failed:", error);
    // Audit log the failure too
    await writeAIAnalysisLog({
      promptKey: "legal_question_generator",
      inputSummary: `sourceTitle=${sourceTitle}; articleNumber=${articleNumber ?? "n/a"}; lang=${language}`,
      responseExcerpt: `ERROR: ${error instanceof Error ? error.message : String(error)}`,
      latencyMs: Date.now() - startedAt,
      safetyFlags: ["generation_failed"],
    });
    return [];
  }
}

// ----- Answer Generation (Spec §18-19, 23-24) -----

/**
 * Generate a source-grounded answer (Spec §18).
 * 
 * Pipeline: Question + Jurisdiction + Legal Issue + Retrieved Sources + Source Version → AI → Grounded Answer
 *
 * CRITICAL (Spec §23): If sources don't establish the answer, do NOT invent it.
 * CRITICAL (Spec §24): Must distinguish uncertainty levels.
 */
export async function generateGroundedAnswer(
  questionText: string,
  retrievedSources: Array<{
    lawName: string;
    articleNumber?: string;
    content: string;
    status: string;
  }>,
  language: Language = "ar",
): Promise<{ answer: string; structuredAnswer: StructuredAnswer; citations: CitationData[]; uncertainty: UncertaintyLevel; confidence: number }> {
  const sourcesText = retrievedSources
    .map((s, i) => `[المصدر ${i + 1}] ${s.lawName}${s.articleNumber ? ` — المادة ${s.articleNumber}` : ""} (${s.status})\n${s.content}`)
    .join("\n\n");

  const prompt = language === "ar"
    ? `أنت مساعد قانوني متخصص في القانون الإماراتي. مهمتك هي الإجابة على الأسئلة القانونية بناءً على المصادر القانونية المقدمة فقط.

**قواعد صارمة:**
- لا تخترع قواعد قانونية. إذا لم تكن المصادر كافية، قل ذلك بوضوح.
- لا تخلق يقيناً زائفاً.
- أجب بناءً على النصوص القانونية المقدمة فقط.
- إذا تعارضت المصادر، اذكر ذلك.
- الإجابة مولّدة بالذكاء الاصطناعي ولا يراجعها أو يعتمدها أي محامٍ؛ لا تلمّح لغير ذلك. لا توصِ بأي محامٍ ولا تتنبأ بالنتائج ولا تقدّم استراتيجية لقضية بعينها. إذا كان السؤال خارج القانون الإماراتي أو المصادر المقدمة فقل ذلك.

السؤال: ${questionText}

المصادر القانونية المتاحة:
${sourcesText || "لا توجد مصادر متاحة."}

أجب بالتنسيق التالي (JSON):
{
  "shortAnswer": "إجابة موجزة (1-2 جملة)",
  "whatLawProvides": "شرح ما ينص عليه القانون",
  "exceptions": "الاستثناءات المهمة",
  "inPractice": "ما قد يعنيه ذلك عملياً",
  "relevantProvisions": "المواد القانونية ذات الصلة",
  "whenToSeekHelp": "بصورة عامة فقط: متى قد يلزم الرجوع إلى محامٍ مرخّص (دون ترشيح أي محامٍ)",
  "citations": [{"sourceName": "اسم القانون", "articleNumber": "رقم المادة", "excerpt": "نص مقتبس", "proposition": "الاقتراح القانوني المدعوم"}],
  "uncertaintyLevel": "CLEAR_LEGAL_RULE|FACT_DEPENDENT|INSUFFICIENT_SOURCE_INFO|CONFLICTING_SOURCES|REQUIRES_PROFESSIONAL_REVIEW",
  "confidence": 0.0-1.0
}

الإجابة (JSON فقط):`
    : `You are a legal assistant specializing in UAE law. Your task is to answer legal questions based ONLY on the provided legal sources.

**STRICT RULES:**
- Do NOT invent legal rules. If sources are insufficient, say so clearly.
- Do NOT create false certainty.
- Answer based ONLY on the provided legal texts.
- If sources conflict, state this clearly.
- The answer is AI-generated and is not reviewed or approved by any lawyer; never imply otherwise. Never recommend a lawyer, predict outcomes or give case-specific strategy. If the question is outside UAE law or the sources provided, say so.

Question: ${questionText}

Available Legal Sources:
${sourcesText || "No sources available."}

Respond in the following JSON format:
{
  "shortAnswer": "Brief answer (1-2 sentences)",
  "whatLawProvides": "What the law generally provides",
  "exceptions": "Important exceptions",
  "inPractice": "What this may mean in practice",
  "relevantProvisions": "Relevant legal provisions",
  "whenToSeekHelp": "In general terms only: when a licensed lawyer may be needed (never recommend a specific lawyer)",
  "citations": [{"sourceName": "Law name", "articleNumber": "Article number", "excerpt": "Cited text", "proposition": "Legal proposition supported"}],
  "uncertaintyLevel": "CLEAR_LEGAL_RULE|FACT_DEPENDENT|INSUFFICIENT_SOURCE_INFO|CONFLICTING_SOURCES|REQUIRES_PROFESSIONAL_REVIEW",
  "confidence": 0.0-1.0
}

Answer (JSON only):`;

  const startedAt = Date.now();
  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return noSourcesAnswer(language);
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: AI_MODEL });
    const result = await model.generateContent(prompt);
    const text = result.response.text();

    // Parse JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return noSourcesAnswer(language);
    }

    const parsed = JSON.parse(jsonMatch[0]);

    const structuredAnswer: StructuredAnswer = {
      shortAnswer: parsed.shortAnswer || "",
      whatLawProvides: parsed.whatLawProvides || "",
      exceptions: parsed.exceptions || "",
      inPractice: parsed.inPractice || "",
      relevantProvisions: parsed.relevantProvisions || "",
      whenToSeekHelp: parsed.whenToSeekHelp || "",
    };

    // Build full answer text from structured sections
    const fullAnswer = buildAnswerText(structuredAnswer, language);

    // ── Hallucination control step (Decision §5.5) ─────────────────────
    // Validate every LLM-emitted citation. Unverifiable citations get flagged
    // with "unverified_citation" in safetyFlags. We do NOT block the answer
    // from being returned — the caller (admin queue) decides what to do with
    // unverified citations. But we DO log them so the admin can see.
    const rawCitations: Array<{ sourceName?: string; articleNumber?: string; excerpt?: string; proposition: string }> =
      (parsed.citations || []).map((c: Record<string, string>) => ({
        sourceName: c.sourceName,
        articleNumber: c.articleNumber,
        excerpt: c.excerpt,
        proposition: c.proposition || "",
      }));

    const { citations: validatedCitations, safetyFlags: citationSafetyFlags } =
      await validateAndEnrichCitations(rawCitations);

    // Combine citation safety flags with other safety flags
    const allSafetyFlags: string[] = [...citationSafetyFlags];
    if (parsed.uncertaintyLevel === "INSUFFICIENT_SOURCE_INFO") {
      allSafetyFlags.push("insufficient_sources");
    }
    if (parsed.uncertaintyLevel === "CONFLICTING_SOURCES") {
      allSafetyFlags.push("conflicting_sources");
    }

    const confidence = typeof parsed.confidence === "number" ? parsed.confidence : 0.5;

    // ── AI audit log (Decision §5.3 / hard constraint #6) ───────────────
    const retrievedSourceIds = retrievedSources
      .map((s) => `${s.lawName}:${s.articleNumber ?? ""}`)
      // Deduplicate
      .filter((v, i, arr) => arr.indexOf(v) === i);

    await writeAIAnalysisLog({
      promptKey: "legal_answer_generator",
      inputSummary: `question=${questionText.slice(0, 500)}; sources=${retrievedSources.length}; lang=${language}`,
      retrievedSourceIds,
      responseExcerpt: fullAnswer,
      confidence,
      safetyFlags: allSafetyFlags,
      latencyMs: Date.now() - startedAt,
    });

    return {
      answer: fullAnswer,
      structuredAnswer,
      citations: validatedCitations,
      uncertainty: (parsed.uncertaintyLevel || "INSUFFICIENT_SOURCE_INFO") as UncertaintyLevel,
      confidence,
    };
  } catch (error) {
    console.error("[knowledge] answer generation failed:", error);
    // Audit log the failure
    await writeAIAnalysisLog({
      promptKey: "legal_answer_generator",
      inputSummary: `question=${questionText.slice(0, 500)}; sources=${retrievedSources.length}; lang=${language}`,
      responseExcerpt: `ERROR: ${error instanceof Error ? error.message : String(error)}`,
      latencyMs: Date.now() - startedAt,
      safetyFlags: ["generation_failed"],
    });
    return noSourcesAnswer(language);
  }
}

function noSourcesAnswer(language: Language) {
  const insufficient: UncertaintyLevel = "INSUFFICIENT_SOURCE_INFO";
  const msg = language === "ar"
    ? {
        shortAnswer: "المصادر القانونية المتاحة غير كافية للإجابة على هذا السؤال بدقة.",
        whatLawProvides: "لم يتم العثور على نصوص قانونية محددة تتعلق بهذا السؤال في قاعدة البيانات الحالية.",
        exceptions: "",
        inPractice: "قد تكون هناك تشريعات أو تعديلات حديثة لم يتم إضافتها بعد إلى النظام.",
        relevantProvisions: "لا توجد مواد محددة متاحة حالياً.",
        whenToSeekHelp: "ننصح بالاستعانة بمحامي مختص للحصول على إجابة دقيقة تناسب وضعك الخاص.",
      }
    : {
        shortAnswer: "Available legal sources are insufficient to answer this question accurately.",
        whatLawProvides: "No specific legal texts related to this question were found in the current database.",
        exceptions: "",
        inPractice: "There may be recent legislation or amendments not yet added to the system.",
        relevantProvisions: "No specific provisions are currently available.",
        whenToSeekHelp: "We recommend consulting a qualified lawyer for an accurate answer specific to your situation.",
      };

  return {
    answer: buildAnswerText(msg, language),
    structuredAnswer: msg,
    citations: [],
    uncertainty: insufficient,
    confidence: 0,
  };
}

function buildAnswerText(sa: StructuredAnswer, language: Language): string {
  if (language === "ar") {
    const parts = [`## إجابة موجزة\n${sa.shortAnswer}`];
    if (sa.whatLawProvides) parts.push(`## ما ينص عليه القانون\n${sa.whatLawProvides}`);
    if (sa.exceptions) parts.push(`## استثناءات مهمة\n${sa.exceptions}`);
    if (sa.inPractice) parts.push(`## ما قد يعنيه ذلك عملياً\n${sa.inPractice}`);
    if (sa.relevantProvisions) parts.push(`## المواد القانونية ذات الصلة\n${sa.relevantProvisions}`);
    if (sa.whenToSeekHelp) parts.push(`## متى يكون الاستعانة بمحامي مناسباً\n${sa.whenToSeekHelp}`);
    return parts.join("\n\n");
  }
  const parts = [`## Short Answer\n${sa.shortAnswer}`];
  if (sa.whatLawProvides) parts.push(`## What the Law Generally Provides\n${sa.whatLawProvides}`);
  if (sa.exceptions) parts.push(`## Important Exceptions\n${sa.exceptions}`);
  if (sa.inPractice) parts.push(`## What This May Mean in Practice\n${sa.inPractice}`);
  if (sa.relevantProvisions) parts.push(`## Relevant Legal Provisions\n${sa.relevantProvisions}`);
  if (sa.whenToSeekHelp) parts.push(`## When Professional Legal Advice May Be Appropriate\n${sa.whenToSeekHelp}`);
  return parts.join("\n\n");
}

// ----- Question Normalization via AI (Spec §11) -----

/**
 * AI-powered question normalization.
 */
export async function normalizeQuestionWithAI(
  rawQuestion: string,
  language: Language,
): Promise<NormalizationResult | null> {
  try {
    const { GoogleGenerativeAI } = await import("@google/generative-ai");
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: AI_MODEL });

    const prompt = language === "ar"
      ? `.Normalize this Arabic legal question into a formal, clear version suitable for matching.\nOriginal: ${rawQuestion}\n\nRespond in JSON: {"normalized": "..."}\nNormalized:`
      : `Normalize this English legal question into a formal, clear version suitable for matching.\nOriginal: ${rawQuestion}\n\nRespond in JSON: {"normalized": "..."}\nNormalized:`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const match = text.match(/\{[\s\S]*?\}/);
    if (!match) return null;

    const parsed = JSON.parse(match[0]);
    return {
      original: rawQuestion,
      normalized: parsed.normalized,
      language,
    };
  } catch {
    return null;
  }
}

// ----- Semantic Duplicate Check (Spec §42) -----

/**
 * Semantic duplicate check using embeddings.
 */
export async function semanticDuplicateCheck(
  questionText: string,
  _options?: {
    jurisdictionId?: string;
    practiceAreaId?: string;
    excludeQuestionId?: string;
  },
): Promise<DuplicateCheckResult | null> {
  const embedResult = await generateEmbedding(questionText);
  if (!embedResult) return null;

  // Note: embeddings on LegalQuestion not yet implemented;
  // this stub returns empty results until the embedding column is added.
  void embedResult;

  // Embedding-based similarity search is not yet available because
  // LegalQuestion lacks an embedding column. Return null (no duplicate detected).
  // TODO: Add embedding column and use pgvector cosine distance here.
  return null;
}

// ----- Full Q&A Generation Job (Spec §16-17) -----

/**
 * Execute a Q&A generation job (background task).
 * Spec §16: AI generation must run as background jobs.
 */
export async function executeGenerationJob(jobId: string): Promise<void> {
 const job = await prisma.qAGenerationJob.findUnique({ where: { id: jobId } });
  if (!job || job.status !== "pending") return;

  // Mark as running
  await prisma.qAGenerationJob.update({
    where: { id: jobId },
    data: { status: "running", startedAt: new Date() },
  });

  try {
    // Get source text
    let sourceText = "";
 let sourceTitle = "";
    let articleNumber: string | undefined;

    if (job.sectionId) {
      const section = await prisma.legalSourceSection.findUnique({
        where: { id: job.sectionId },
        include: { source: { select: { title: true, titleEn: true } } },
      });
      if (!section) throw new Error("Section not found");
      sourceText = section.text;
      sourceTitle = section.source.title;
      articleNumber = section.articleNumber ?? undefined;
    } else if (job.sourceId) {
      const source = await prisma.legalSource.findUnique({ where: { id: job.sourceId } });
      if (!source) throw new Error("Source not found");
      sourceText = source.fullText ?? "";
      sourceTitle = source.title;
    } else {
      throw new Error("No source or section specified");
    }

    // Step 1: Generate questions
    const language: Language = "ar"; // default
    const questions = await generateQuestionsFromSource(sourceText, sourceTitle, articleNumber, language);

    if (questions.length === 0) {
      await prisma.qAGenerationJob.update({
        where: { id: jobId },
        data: { status: "failed", error: "No questions generated", completedAt: new Date() },
      });
      return;
    }

    // Use the first question for this job
    const questionText = questions[0];

    // Step 2: Retrieve relevant legal sources
    const { searchLegislation } = await import("../../legal-corpus");
    const searchResult = await searchLegislation(questionText, { limit: 5 });
    if (!searchResult.ok) {
      throw new Error(`Source retrieval failed: ${searchResult.error.message}`);
    }
    const retrievedSources = searchResult.value.map((r) => ({
      lawName: r.lawName,
      articleNumber: r.articleNumber ?? undefined,
      content: r.content,
      status: r.status,
    }));

    // Step 3: Generate grounded answer
    const result = await generateGroundedAnswer(questionText, retrievedSources, language);

    // Step 4: Update job with results
    await prisma.qAGenerationJob.update({
      where: { id: jobId },
      data: {
        topic: sourceTitle,
        proposedQuestion: questionText,
        generatedAnswer: result.answer,
        status: "completed",
        aiProvider: AI_PROVIDER,
        aiModel: AI_MODEL,
        promptVersion: getPromptVersionString("legal_answer_generator"),
        qualityLevel: result.confidence > 0.7 ? "LEVEL_1" : "LEVEL_0",
        reviewStatus: "pending_review",
        completedAt: new Date(),
      },
    });

    // Audit log: the underlying generateGroundedAnswer call already wrote its
    // own AIAnalysisLog row. We don't need to write a second one here — the
    // job row above + the AIAnalysisLog row from generateGroundedAnswer
    // together provide full auditability for this job.
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    await prisma.qAGenerationJob.update({
      where: { id: jobId },
      data: { status: "failed", error: msg, completedAt: new Date() },
    });
    // Best-effort audit log of the failure
    await writeAIAnalysisLog({
      promptKey: "legal_answer_generator",
      inputSummary: `jobId=${jobId}; sectionId=${job.sectionId ?? "n/a"}; sourceId=${job.sourceId ?? "n/a"}`,
      responseExcerpt: `JOB ERROR: ${msg}`,
      safetyFlags: ["job_failed"],
    });
  }
}
