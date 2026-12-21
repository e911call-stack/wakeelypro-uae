import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/session-server";
import { createCorpusArticle } from "@/lib/admin/legal-corpus";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  lawName: z.string().min(1).max(500),
  lawNameEn: z.string().max(500).nullable().optional(),
  lawType: z.string().min(1),
  articleNumber: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  content: z.string().min(1),
  sourceUrl: z.string().url().nullable().optional(),
});

/**
 * POST /api/admin/law
 *
 * Creates a new LegalCorpus article. The article starts as status=in_force.
 * Embeddings are NOT generated here — the admin must run /api/admin/bootstrap
 * or /api/mcp/migrate with reembed=true to generate the vector embedding for
 * RAG search.
 */
export async function POST(req: NextRequest) {
  try {
    const { session } = await requirePermission("legal_content:write");

    const rl = await checkRateLimitAsync(`admin_create_corpus:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { id } = await createCorpusArticle({
      lawName: parsed.data.lawName,
      lawNameEn: parsed.data.lawNameEn ?? null,
      lawType: parsed.data.lawType,
      articleNumber: parsed.data.articleNumber ?? null,
      title: parsed.data.title ?? null,
      content: parsed.data.content,
      sourceUrl: parsed.data.sourceUrl ?? null,
    });

    await audit("corpus.created", "LegalCorpus", id, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_create",
      after: { lawName: parsed.data.lawName, lawType: parsed.data.lawType, articleNumber: parsed.data.articleNumber },
    });

    return NextResponse.json({
      ok: true,
      id,
      message: `Article "${parsed.data.lawName}" created. Run the RAG ingest to generate its embedding.`,
    });
  } catch (e) {
    return handleApiError("admin:law-create", e);
  }
}
