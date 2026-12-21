import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifySessionStrict } from "@/lib/session-server";
import { buildToolTurn } from "@/lib/concierge/engine";
import { validateToolCall } from "@/lib/concierge/llm-brain";
import { getProvision, searchLegislation } from "@/lib/legal-corpus";
import { FREE_LAW_LOOKUPS, LAW_TYPES, isLawTool } from "@/lib/voice-live/law-tools";
import {
  FREE_COOKIE,
  FREE_COOKIE_MAX_AGE,
  readFreeUsed,
  serializeFreeCount,
} from "@/lib/voice-live/free-quota";
import { areVoiceLawToolsEnabled } from "@/lib/voice-live/config";

/**
 * POST /api/voice/live-tool  { name, args, locale }
 *
 * The live call's model asks to run one of the platform tools. Two families:
 *
 *  1. Concierge tools (filter services, track case, wizards, contact) →
 *     re-validated against the SAME declarations the text concierge uses and
 *     rendered with the same curated copy. Returns { turn }.
 *
 *  2. Law-library tools (search_uae_law, get_uae_article) → read
 *     the platform's own UAE law corpus (RAG). Anonymous visitors get
 *     FREE_LAW_LOOKUPS lookups (signed cookie), then must sign in. Returns
 *     { kind: "law", ... }. Gated by VOICE_LAW_TOOLS: unless it is "on",
 *     these tools are rejected with 403 `law_tools_disabled` (they are also
 *     excluded from the token-locked declarations — see voice-live/config).
 *
 * Unknown tools, bad enums and missing params are rejected with 400.
 */
export const dynamic = "force-dynamic";

const MAX_SNIPPET = 900;

function clip(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > MAX_SNIPPET ? `${t.slice(0, MAX_SNIPPET)}…` : t;
}

function str(v: unknown, min: number, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length >= min && t.length <= max ? t : null;
}

async function handleLaw(
  req: Request,
  name: "search_uae_law" | "get_uae_article",
  rawArgs: unknown,
  signedIn: boolean,
): Promise<NextResponse> {
  const args = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
  const headers = { "Cache-Control": "no-store" };

  // Validate first — bad calls never burn a free lookup.
  let run: () => Promise<Record<string, unknown>>;
  if (name === "search_uae_law") {
    const query = str(args.query, 2, 200);
    if (!query) return NextResponse.json({ error: "invalid_tool_call" }, { status: 400 });
    let lawType: string | undefined;
    if (args.lawType !== undefined && args.lawType !== null && args.lawType !== "") {
      if (typeof args.lawType !== "string" || !(LAW_TYPES as readonly string[]).includes(args.lawType)) {
        return NextResponse.json({ error: "invalid_tool_call" }, { status: 400 });
      }
      lawType = args.lawType;
    }
    run = async () => {
      const r = await searchLegislation(query, { limit: 3, lawType });
      if (!r.ok) return { error: "library_unavailable" };
      return {
        found: r.value.length > 0,
        results: r.value.slice(0, 3).map((a) => ({
          law: a.lawName,
          article: a.articleNumber,
          title: a.title,
          status: a.status,
          text: clip(a.content),
        })),
      };
    };
  } else {
    const lawName = str(args.lawName, 2, 120);
    const articleNumber = str(args.articleNumber, 1, 40);
    if (!lawName || !articleNumber) {
      return NextResponse.json({ error: "invalid_tool_call" }, { status: 400 });
    }
    run = async () => {
      const r = await getProvision(lawName, articleNumber);
      if (!r.ok) return { error: "library_unavailable" };
      const p = r.value;
      if (!p) return { found: false, results: [] };
      return {
        found: true,
        results: [
          {
            law: p.lawName,
            article: p.articleNumber,
            title: p.title,
            status: p.status,
            amendedBy: p.amendedBy,
            supersededBy: p.supersededBy,
            text: clip(p.content),
          },
        ],
      };
    };
  }

  // Signed-in users: normal budget. Anonymous: free allowance + IP backstop.
  let usedBefore = 0;
  if (!signedIn) {
    usedBefore = readFreeUsed(req);
    if (usedBefore >= FREE_LAW_LOOKUPS) {
      return NextResponse.json(
        { kind: "law", loginRequired: true, remainingFree: 0 },
        { headers },
      );
    }
  }

  const denied = await enforceRateLimit(req, {
    bucket: signedIn ? "voice-law-user" : "voice-law-anon",
    perMinute: signedIn ? 10 : 6,
    perHour: signedIn ? 60 : 12,
    failOpen: true, // each lookup costs one embedding call; still capped per instance
  });
  if (denied) return denied;

  const output = await run();
  const res = NextResponse.json(
    {
      kind: "law",
      ...output,
      remainingFree: signedIn ? null : FREE_LAW_LOOKUPS - (usedBefore + 1),
    },
    { headers },
  );

  if (!signedIn) {
    const value = serializeFreeCount(usedBefore + 1);
    if (value) {
      res.cookies.set(FREE_COOKIE, value, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: FREE_COOKIE_MAX_AGE,
        path: "/",
      });
    }
  }
  return res;
}

export async function POST(req: Request) {
  const session = await verifySessionStrict();
  const denied = await enforceRateLimit(req, {
    bucket: "voice-live-tool",
    identity: session?.id,
    perMinute: 30,
    perHour: 300,
    failOpen: true, // UX path, same class as /api/concierge/chat
  });
  if (denied) return denied;

  let body: { name?: unknown; args?: unknown; locale?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  if (isLawTool(body.name)) {
    if (!areVoiceLawToolsEnabled()) {
      return NextResponse.json(
        {
          error: "law_tools_disabled",
          detail: "Law lookups are not enabled on voice calls right now.",
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }
    return handleLaw(req, body.name, body.args, Boolean(session));
  }

  const locale = body.locale === "en" ? "en" : "ar";
  const toolCall = validateToolCall(body.name, body.args);
  if (!toolCall) {
    return NextResponse.json({ error: "invalid_tool_call" }, { status: 400 });
  }

  return NextResponse.json(
    { turn: buildToolTurn(toolCall, locale) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
