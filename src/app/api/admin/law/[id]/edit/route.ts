import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { updateCorpusArticle } from "@/lib/admin/legal-corpus";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  lawName: z.string().min(1).max(500).optional(),
  lawNameEn: z.string().max(500).nullable().optional(),
  lawType: z.string().min(1).optional(),
  articleNumber: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  content: z.string().min(1).optional(),
  sourceUrl: z.string().url().nullable().optional(),
});

/**
 * PATCH /api/admin/law/[id]/edit
 *
 * Updates an existing LegalCorpus article. Does NOT change status — use
 * the /status endpoint for amendments/repeals/supersessions.
 *
 * If content changes, the admin should re-run the RAG ingest to update
 * the embedding (we don't auto-regenerate embeddings here to avoid
 * blocking the request on a Gemini API call).
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("legal_content:write");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_edit_corpus:${session.id}`, { perMinute: 20, perHour: 100 });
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

    const existing = await prisma.legalCorpus.findUnique({
      where: { id },
      select: { id: true, lawName: true, lawType: true, articleNumber: true, content: true, title: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await updateCorpusArticle(id, parsed.data);

    await audit("corpus.updated", "LegalCorpus", id, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_edit",
      before: {
        lawName: existing.lawName,
        lawType: existing.lawType,
        articleNumber: existing.articleNumber,
        title: existing.title,
        contentChanged: parsed.data.content !== undefined && parsed.data.content !== existing.content,
      },
      after: parsed.data,
    });

    return NextResponse.json({
      ok: true,
      message: `Article "${parsed.data.lawName ?? existing.lawName}" updated.`,
    });
  } catch (e) {
    return handleApiError("admin:law-edit", e);
  }
}
