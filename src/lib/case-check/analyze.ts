import "server-only";

/**
 * Server side of "check my case": retrieve → reason → verify.
 *
 *  1. RETRIEVE: several searches across the WHOLE UAE law corpus (no
 *     law-type filter, so every law the platform holds is in scope), using
 *     the category's base topics plus the user's own answers.
 *  2. REASON: one model call that may only cite sources by id (S1…Sn).
 *  3. VERIFY: verifyClaims() drops any claim without a retrieved source and
 *     copies law names and article numbers from the retrieved records.
 *
 * If no model provider is configured, or no source is found, the report says
 * so and recommends a lawyer. It never invents an article or a deadline.
 */

import { searchLegislation, type SearchResult } from "../legal-corpus";
import { generateText, hasAvailableProvider } from "../ai";
import { CATEGORY_QUESTIONS, type CaseCategory, type CaseState } from "./flow";
import {
  parseRawClaims,
  verifyClaims,
  type RetrievedSource,
  type VerifiedClaim,
} from "./verify";

const BASE_TOPICS: Record<CaseCategory, string[]> = {
  tenancy: ["عقد الإيجار", "إخلاء المأجور", "بدل الإيجار", "الوديعة", "قطع الكهرباء والمياه"],
  consumer: ["حماية المستهلك", "ضمان السلعة", "استبدال السلعة", "العيب الخفي", "إعادة المبلغ"],
  employment: ["عقد العمل", "الأجور غير المدفوعة", "إنهاء خدمة العامل", "الاستقالة", "إشعار الإنهاء"],
};

const MAX_SOURCES = 15;
const MAX_QUERY_LENGTH = 160;
const MAX_SOURCE_TEXT = 700;

export interface CaseAnalysis {
  status: "ok" | "no_sources" | "unavailable";
  issues: VerifiedClaim[];
  droppedCount: number;
  gaps: string[];
  sources: Array<{ id: string; lawName: string; articleNumber: string | null; status: string }>;
}

function queriesFor(state: CaseState): string[] {
  const base = state.category ? BASE_TOPICS[state.category] : [];
  const fromAnswers = Object.values(state.answers).map((a) => a.slice(0, MAX_QUERY_LENGTH));
  return [...base, ...fromAnswers].filter((q) => q.trim().length >= 2);
}

async function retrieve(state: CaseState): Promise<Array<SearchResult & { id: string }>> {
  const found = new Map<string, SearchResult>();
  for (const q of queriesFor(state)) {
    const r = await searchLegislation(q, { limit: 5 });
    if (!r.ok) continue;
    for (const hit of r.value) {
      if (!found.has(hit.id)) found.set(hit.id, hit);
    }
  }
  return [...found.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SOURCES)
    .map((h, i) => ({ ...h, id: `S${i + 1}` }));
}

function buildPrompt(state: CaseState, sources: Array<SearchResult & { id: string }>, locale: "ar" | "en"): string {
  const category = state.category ?? "tenancy";
  const facts = CATEGORY_QUESTIONS[category]
    .map((q) => `- ${locale === "ar" ? q.ar : q.en}\n  ${state.answers[q.id] ?? "—"}`)
    .join("\n");
  const sourceBlock = sources
    .map(
      (s) =>
        `[${s.id}] ${s.lawName}${s.articleNumber ? `، ${s.articleNumber}` : ""} (${s.status})\n${s.content.slice(0, MAX_SOURCE_TEXT)}`,
    )
    .join("\n\n");

  return [
    `Language of the answer: ${locale === "ar" ? "Modern Standard Arabic" : "English"}.`,
    `Category: ${category}.`,
    "User's facts:",
    facts,
    "",
    "Retrieved UAE law sources (the ONLY sources you may use):",
    sourceBlock,
    "",
    "Task: list possible legal issues that may apply to these facts, using only the sources above.",
    "Rules:",
    "- Each issue must cite one or more source ids from the list, e.g. [\"S2\"].",
    "- Use cautious wording: 'possible issue, needs verification'. Never state a final court conclusion.",
    "- Do not mention any law or article that is not in the list. Do not invent deadlines.",
    "- List facts that are missing or contradictory as missingEvidence.",
    "Reply with JSON only, in this shape:",
    '{"issues":[{"statement":"...","sourceIds":["S1"],"confidence":"low|medium","missingEvidence":["..."]}]}',
  ].join("\n");
}

export async function analyzeCase(state: CaseState, locale: "ar" | "en"): Promise<CaseAnalysis> {
  const sources = await retrieve(state);
  const sourceList = sources.map((s) => ({
    id: s.id,
    lawName: s.lawName,
    articleNumber: s.articleNumber,
    status: s.status,
  }));

  if (sources.length === 0) {
    return { status: "no_sources", issues: [], droppedCount: 0, gaps: [], sources: sourceList };
  }
  if (!hasAvailableProvider()) {
    return { status: "unavailable", issues: [], droppedCount: 0, gaps: [], sources: sourceList };
  }

  const reply = await generateText({
    systemMessage:
      "You are a careful UAE legal information assistant. You output strict JSON and cite only the provided source ids. Your output is AI-generated general legal information only: never say or imply a lawyer reviewed it, never recommend or name a lawyer, never predict outcomes or give case-specific strategy.",
    prompt: buildPrompt(state, sources, locale),
    temperature: 0.2,
    topP: 0.8,
    maxOutputTokens: 2048,
    timeoutMs: 30_000,
  });
  if (!reply.ok) {
    return { status: "unavailable", issues: [], droppedCount: 0, gaps: [], sources: sourceList };
  }

  const retrieved: RetrievedSource[] = sources.map((s) => ({
    id: s.id,
    lawName: s.lawName,
    articleNumber: s.articleNumber,
    status: s.status,
  }));
  const { kept, dropped } = verifyClaims(parseRawClaims(reply.text), retrieved);
  const gaps = [...new Set(kept.flatMap((k) => k.missingEvidence))].slice(0, 12);

  return {
    status: "ok",
    issues: kept,
    droppedCount: dropped.length,
    gaps,
    sources: sourceList,
  };
}

export { CASE_DISCLAIMER } from "./flow";
