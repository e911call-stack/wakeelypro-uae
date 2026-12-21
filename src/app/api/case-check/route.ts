import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  CATEGORIES,
  MAX_ANSWER_LENGTH,
  answerQuestion,
  chooseCategory,
  confirmSummary,
  currentQuestion,
  editAnswer,
  initialCaseState,
  summaryLines,
  CATEGORY_QUESTIONS,
  type CaseCategory,
  type CaseStage,
  type CaseState,
} from "@/lib/case-check/flow";
import { CASE_DISCLAIMER, analyzeCase } from "@/lib/case-check/analyze";

/**
 * POST /api/case-check
 *
 * Stateless guided "check my case" flow. The client keeps the CaseState and
 * sends it back with each step; the server stores nothing (no transcript, no
 * audio). Actions:
 *   start      → initial state
 *   category   → value: "tenancy" | "consumer" | "employment"
 *   answer     → value: text for the current question
 *   edit       → questionId + value (while reviewing the summary)
 *   confirm    → the user confirmed the summary
 *   analyze    → retrieval + verified analysis (needs stage "confirmed")
 *
 * Public, like the concierge: rate limited per IP. Analysis is the only step
 * that calls an AI provider or the database, so it has the strictest limit.
 */
export const dynamic = "force-dynamic";

const STAGES: readonly CaseStage[] = ["category", "questions", "summary", "confirmed"];
const ACTIONS = ["start", "category", "answer", "edit", "confirm", "analyze"] as const;
type Action = (typeof ACTIONS)[number];

function bad(): NextResponse {
  return NextResponse.json({ error: "invalid_request" }, { status: 400 });
}

function parseState(raw: unknown): CaseState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!STAGES.includes(o.stage as CaseStage)) return null;
  const category =
    o.category === null || o.category === undefined
      ? null
      : (CATEGORIES as readonly string[]).includes(o.category as string)
        ? (o.category as CaseCategory)
        : undefined;
  if (category === undefined) return null;
  if (!o.answers || typeof o.answers !== "object" || Array.isArray(o.answers)) return null;
  const answers: Record<string, string> = {};
  for (const [k, v] of Object.entries(o.answers as Record<string, unknown>)) {
    if (typeof v !== "string" || v.length > MAX_ANSWER_LENGTH) return null;
    answers[k.slice(0, 40)] = v;
  }
  const qIndex = typeof o.qIndex === "number" && Number.isInteger(o.qIndex) && o.qIndex >= 0 && o.qIndex <= 20 ? o.qIndex : null;
  if (qIndex === null) return null;
  return { stage: o.stage as CaseStage, category, answers, qIndex };
}

function publicView(state: CaseState, locale: "ar" | "en") {
  const q = currentQuestion(state);
  return {
    state,
    question: q ? { id: q.id, text: locale === "ar" ? q.ar : q.en } : null,
    summary: state.stage === "summary" || state.stage === "confirmed" ? summaryLines(state, locale) : null,
  };
}

export async function POST(req: Request) {
  const denied = await enforceRateLimit(req, {
    bucket: "case-check",
    perMinute: 30,
    perHour: 200,
    failOpen: true,
  });
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return bad();
  }
  if (!body || typeof body !== "object") return bad();

  const action = body.action as Action;
  if (!ACTIONS.includes(action)) return bad();
  const locale: "ar" | "en" = body.locale === "en" ? "en" : "ar";
  const value = typeof body.value === "string" ? body.value : "";

  if (action === "start") {
    return NextResponse.json({ ...publicView(initialCaseState(), locale), disclaimer: CASE_DISCLAIMER }, { headers: { "Cache-Control": "no-store" } });
  }

  const state = parseState(body.state);
  if (!state) return bad();

  if (action === "analyze") {
    if (state.stage !== "confirmed") {
      return NextResponse.json({ error: "summary_not_confirmed" }, { status: 409 });
    }
    const analysis = await analyzeCase(state, locale);
    return NextResponse.json(
      { analysis, disclaimer: CASE_DISCLAIMER },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  let next = state;
  if (action === "category") {
    if (!(CATEGORIES as readonly string[]).includes(value)) return bad();
    next = chooseCategory(state, value);
  } else if (action === "answer") {
    if (!value.trim()) return bad();
    next = answerQuestion(state, value);
  } else if (action === "edit") {
    const questionId = typeof body.questionId === "string" ? body.questionId : "";
    if (!value.trim() || !state.category) return bad();
    const known = CATEGORY_QUESTIONS[state.category].some((q) => q.id === questionId);
    if (!known) return bad();
    next = editAnswer(state, questionId, value);
  } else if (action === "confirm") {
    next = confirmSummary(state);
  }

  return NextResponse.json(publicView(next, locale), { headers: { "Cache-Control": "no-store" } });
}
