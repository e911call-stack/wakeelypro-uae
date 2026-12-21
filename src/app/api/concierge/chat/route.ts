import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifySessionStrict } from "@/lib/session-server";
import { buildToolTurn, resolveTurn } from "@/lib/concierge/engine";
import { escalateTurn } from "@/lib/concierge/llm-brain";
import { CONCIERGE_TOOL_NAMES } from "@/lib/concierge/tools";
import { ROUTES } from "@/lib/concierge/catalog";
import type {
  ConciergeLocale,
  ConciergeTurn,
  DialogContext,
} from "@/lib/concierge/types";

/**
 * POST /api/concierge/chat — the LLM escalation endpoint.
 *
 * The concierge brain is deterministic (src/lib/concierge/*): instant, free,
 * zero hallucination. When a turn comes back `escalatable` (no keyword or
 * tool matched the message), the client sends it here. Flow:
 *
 *   1. Re-run the deterministic engine server-side. If it does NOT consider
 *      the turn escalatable, return that turn unchanged — the deterministic
 *      answer always wins and the LLM is never billed for what rules do.
 *   2. Otherwise escalate to the LLM brain (Gemini function calling, or the
 *      bundled preview LLM):
 *        - tool decision → validated against the same tool declarations and
 *          rendered with the same curated bilingual copy as the engine
 *          (engine.buildToolTurn), so an LLM decision can never produce an
 *          action the platform doesn't have;
 *        - drafted reply → shown with an "AI-assisted" note and the standard
 *          routing actions, under the standing panel disclaimer.
 *   3. Any failure (no provider, timeout, validation) returns { turn: null }
 *      and the client shows its already-computed deterministic fallback.
 *
 * Public + anonymous-friendly (the concierge lives on public pages): rate
 * limited per IP (per session when signed in), fail-open — this is a UX
 * path, mirroring the booking/OTP policy class, not a paid-AI endpoint.
 */
export const dynamic = "force-dynamic";

const MAX_TEXT = 300;
const MAX_HISTORY = 12;
const MAX_HISTORY_ITEM = 400;

interface HistoryItem {
  role: "user" | "assistant";
  text: string;
}

function badRequest(): NextResponse {
  return NextResponse.json({ error: "invalid_request" }, { status: 400 });
}

/** Routing actions attached to every LLM-drafted reply (human channels first). */
function replyActions() {
  return [
    { label: { ar: "المكتبة القانونية", en: "Legal Library" }, href: ROUTES.learn },
    { label: { ar: "اسأل المحامين", en: "Ask the lawyers" }, href: ROUTES.ask },
    { label: { ar: "تحليل وثيقة", en: "Analyze a document" }, href: ROUTES.intake },
    { label: { ar: "دليل المحامين", en: "Lawyer directory" }, href: ROUTES.lawyers },
  ];
}

export async function POST(req: Request) {
  const session = await verifySessionStrict();
  const denied = await enforceRateLimit(req, {
    bucket: "concierge-llm",
    identity: session?.id, // undefined → client IP identity
    perMinute: 6,
    perHour: 40,
    // UX path: degrade to per-instance counting when the limiter backend is
    // down instead of taking the concierge brain offline with it.
    failOpen: true,
  });
  if (denied) return denied;

  let body: {
    text?: unknown;
    locale?: unknown;
    history?: unknown;
    context?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return badRequest();
  }

  if (typeof body.text !== "string") return badRequest();
  const text = body.text.trim().slice(0, MAX_TEXT);
  if (!text) return badRequest();

  let locale: ConciergeLocale | null = null;
  if (body.locale === "en") locale = "en";
  else if (body.locale === "ar") locale = "ar";
  if (!locale) return badRequest();

  let history: HistoryItem[] = [];
  if (Array.isArray(body.history)) {
    history = body.history
      .filter(
        (h): h is HistoryItem =>
          Boolean(h) &&
          typeof h === "object" &&
          ((h as HistoryItem).role === "user" || (h as HistoryItem).role === "assistant") &&
          typeof (h as HistoryItem).text === "string",
      )
      .slice(-MAX_HISTORY)
      .map((h) => ({ role: h.role, text: h.text.slice(0, MAX_HISTORY_ITEM) }));
  }

  let context: DialogContext = {};
  if (body.context && typeof body.context === "object" && !Array.isArray(body.context)) {
    const pendingTool = (body.context as DialogContext).pendingTool;
    if (typeof pendingTool === "string" && CONCIERGE_TOOL_NAMES.includes(pendingTool as never)) {
      context = { pendingTool };
    }
  }

  // 1. Deterministic first — free, instant, and it wins whenever it can.
  const localTurn = resolveTurn({ text, fallbackLocale: locale, context });
  if (!localTurn.escalatable) {
    return NextResponse.json({ turn: localTurn }, { headers: { "Cache-Control": "no-store" } });
  }

  // 2. Escalate.
  const result = await escalateTurn({ text, locale: localTurn.locale, history, env: process.env });
  if (!result) {
    return NextResponse.json({ turn: null }, { headers: { "Cache-Control": "no-store" } });
  }

  let turn: ConciergeTurn;
  if (result.toolCall) {
    // Same curated copy/cards the deterministic engine renders for tools.
    turn = { ...buildToolTurn(result.toolCall, localTurn.locale), ai: true };
  } else {
    turn = {
      locale: localTurn.locale,
      text: result.text ?? "",
      actions: replyActions(),
      context: {},
      ai: true,
    };
  }
  return NextResponse.json({ turn }, { headers: { "Cache-Control": "no-store" } });
}
