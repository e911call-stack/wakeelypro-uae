import { NextResponse } from "next/server";
import { z } from "zod";
import {
  searchLegislation,
  getProvision,
  validateCitation,
  checkCurrency,
  buildLegalStance,
  getCorpusHealth,
  listCorpus,
  checkExists,
  type LegalToolError,
} from "@/lib/legal-corpus";
import { verifySessionStrict } from "@/lib/session-server";
import { guardAdminApi } from "@/lib/session-server";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

/**
 * Self-hosted UAE law API.
 *
 *   GET  /api/mcp/uae-law
 *        → operational health, including articleCount + statusBreakdown.
 *
 *   GET  /api/mcp/uae-law?action=list
 *        → full inventory of the corpus.
 *
 *   GET  /api/mcp/uae-law?action=exists&law=...&article=...
 *        → exists + status + amended/repealed/superseded flags.
 *
 *   POST /api/mcp/uae-law
 *        body: { tool: "search_uae_legislation", args: {...} }
 *        → executes one of the five tools and returns its result.
 *
 * All responses include a bilingual (ar/en) disclaimer where relevant.
 * No external MCP dependency — every call is served from the local
 * LegalCorpus table.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DISCLAIMER_AR =
  "نصوص القانون المعروضة هنا مساعدة بحثية فقط وليست رأياً قانونياً. تحقّق دائماً من المصادر الرسمية قبل الاعتماد.";
const DISCLAIMER_EN =
  "Statutory text shown here is a research aid, not legal advice. Always verify against official sources before relying on it.";

function withDisclaimer<T extends object>(body: T): T & {
  disclaimer: { ar: string; en: string };
  selfHosted: true;
  noExternalDependency: true;
} {
  return {
    ...body,
    disclaimer: { ar: DISCLAIMER_AR, en: DISCLAIMER_EN },
    selfHosted: true as const,
    noExternalDependency: true as const,
  };
}

function errorBody(e: LegalToolError) {
  return withDisclaimer({ error: e.toJSON() });
}

// ---------------------------------------------------------------------------
// GET — health / list / exists
// ---------------------------------------------------------------------------

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const action = (url.searchParams.get("action") ?? "health").toLowerCase();

    // ---- health (default) ----
    if (action === "health") {
      const r = await getCorpusHealth();
      if (!r.ok) {
        return NextResponse.json(errorBody(r.error), { status: 503 });
      }
      return NextResponse.json(withDisclaimer(r.value));
    }

    // ---- list ---- (ADMIN only — full corpus inventory)
    if (action === "list") {
      // C4: fresh DB-backed admin check, not the JWT role claim.
      const guard = await guardAdminApi();
      if (!guard.ok) {
        return NextResponse.json(
          withDisclaimer({ error: "unauthorized" }),
          { status: guard.response.status },
        );
      }
      const r = await listCorpus();
      if (!r.ok) {
        return NextResponse.json(errorBody(r.error), { status: 503 });
      }
      return NextResponse.json(withDisclaimer(r.value));
    }

    // ---- exists ----
    if (action === "exists") {
      const law = url.searchParams.get("law");
      const article = url.searchParams.get("article");
      if (!law) {
        return NextResponse.json(
          withDisclaimer({ error: "Missing 'law' query parameter." }),
          { status: 400 },
        );
      }
      const r = await checkExists(law, article);
      if (!r.ok) {
        return NextResponse.json(errorBody(r.error), { status: 503 });
      }
      return NextResponse.json(withDisclaimer(r.value));
    }

    return NextResponse.json(
      withDisclaimer({
        error: "Unknown action",
        hint: "Use ?action=health | list | exists",
      }),
      { status: 400 },
    );
  } catch (e) {
    return handleApiError("mcp/uae-law:GET", e);
  }
}

// ---------------------------------------------------------------------------
// POST — tool execution
// ---------------------------------------------------------------------------

const ToolCallSchema = z.object({
  tool: z.enum([
    "search_uae_legislation",
    "get_uae_provision",
    "validate_uae_citation",
    "check_uae_law_currency",
    "build_uae_legal_stance",
  ]),
   args: z.record(z.string(), z.unknown()).default({}),
});

export async function POST(req: Request) {
  try {
    // Auth required — previously this endpoint was completely unauthenticated,
    // allowing anyone to spam Gemini embedding calls and enumerate the corpus.
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json(
        withDisclaimer({ error: "unauthorized" }),
        { status: 401 },
      );
    }

    // Per-user rate limit (uses Upstash when configured, falls back to in-memory).
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim();
    const rlKey = `mcp-uae-law:${session.id}`;
    const rl = await checkRateLimitAsync(rlKey, { perMinute: 5, perHour: 50 });
    if (!rl.allowed) {
      return NextResponse.json(
        withDisclaimer({ error: "rate_limited", retryAfter: rl.retryAfter }),
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const json = await req.json().catch(() => null);
    if (!json) {
      return NextResponse.json(
        withDisclaimer({ error: "Invalid JSON body" }),
        { status: 400 },
      );
    }
    const parsed = ToolCallSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        withDisclaimer({ error: "invalid_request", details: parsed.error.flatten() }),
        { status: 400 },
      );
    }
    const { tool, args } = parsed.data;

    // Dispatch — keep this explicit so the type checker helps us.
    let result: unknown;
    let errored: null | { status: number; error: LegalToolError } = null;

    switch (tool) {
      case "search_uae_legislation": {
        const r = await searchLegislation(
          String(args.query ?? ""),
          {
            limit: typeof args.limit === "number" ? args.limit : undefined,
            lawType: typeof args.lawType === "string" ? args.lawType : undefined,
            jurisdiction:
              typeof args.jurisdictionCode === "string"
                ? args.jurisdictionCode
                : typeof args.jurisdiction === "string"
                  ? args.jurisdiction
                  : undefined,
          },
        );
        if (!r.ok) {
          errored = { status: 503, error: r.error };
        } else {
          result = { tool, count: r.value.length, results: r.value };
        }
        break;
      }
      case "get_uae_provision": {
        const r = await getProvision(
          String(args.lawName ?? ""),
          typeof args.articleNumber === "string" ? args.articleNumber : (args.articleNumber ?? null) as string | null,
        );
        if (!r.ok) {
          errored = { status: 503, error: r.error };
        } else {
          result = { tool, provision: r.value };
        }
        break;
      }
      case "validate_uae_citation": {
        const r = await validateCitation(String(args.citation ?? ""));
        if (!r.ok) {
          errored = { status: 503, error: r.error };
        } else {
          result = { tool, validation: r.value };
        }
        break;
      }
      case "check_uae_law_currency": {
        const r = await checkCurrency(
          String(args.lawName ?? ""),
          typeof args.articleNumber === "string" ? args.articleNumber : (args.articleNumber ?? null) as string | null,
        );
        if (!r.ok) {
          errored = { status: 503, error: r.error };
        } else {
          result = { tool, currency: r.value };
        }
        break;
      }
      case "build_uae_legal_stance": {
        const r = await buildLegalStance(
          String(args.question ?? ""),
          {
            limit: typeof args.limit === "number" ? args.limit : undefined,
            jurisdiction:
              typeof args.jurisdictionCode === "string"
                ? args.jurisdictionCode
                : typeof args.jurisdiction === "string"
                  ? args.jurisdiction
                  : undefined,
          },
        );
        if (!r.ok) {
          errored = { status: 503, error: r.error };
        } else {
          result = { tool, stance: r.value };
        }
        break;
      }
      default:
        // unreachable — Zod already constrained the union.
        return NextResponse.json(
          withDisclaimer({ error: `Unknown tool: ${tool}` }),
          { status: 400 },
        );
    }

    // Audit the tool call (best-effort).
    await audit(
      `tool.${tool}`,
      "LegalCorpus",
      "",
      { actorId: session.id, ok: !errored, ip, args },
      !errored,
    );

    if (errored) {
      return NextResponse.json(errorBody(errored.error), { status: errored.status });
    }
    return NextResponse.json(withDisclaimer({ result }));
  } catch (e) {
    return handleApiError("mcp/uae-law:POST", e);
  }
}
