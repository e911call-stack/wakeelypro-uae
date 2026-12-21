import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * POST /api/admin/analyses/[id]/retry
 *
 * Resets a FLAGGED or REJECTED analysis's reviewStatus to PENDING so the
 * analysis pipeline can re-evaluate it. This does NOT re-run the AI call
 * directly — it just clears the review gate so the analysis is eligible
 * for re-processing.
 *
 * Use this when:
 *   - An analysis was incorrectly rejected and should be re-reviewed.
 *   - A prompt version update means old analyses should be re-evaluated.
 *   - An admin wants to retry a failed analysis after fixing an upstream issue.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("analysis:review");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_retry:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const analysis = await prisma.analysis.findUnique({
      where: { id },
      select: { id: true, reviewStatus: true, documentTitle: true, documentId: true, userId: true },
    });
    if (!analysis) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (analysis.reviewStatus === "PENDING") {
      return NextResponse.json({ error: "already_done", message: "Analysis is already PENDING" }, { status: 409 });
    }

    await prisma.analysis.update({
      where: { id },
      data: {
        reviewStatus: "PENDING",
        reviewedById: null,
        reviewNotes: null,
        reviewedAt: null,
      },
    });

    await audit("analysis.retry_requested", "Analysis", id, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_retry",
      before: { reviewStatus: analysis.reviewStatus },
      after: { reviewStatus: "PENDING" },
      metadata: { documentTitle: analysis.documentTitle, documentId: analysis.documentId, userId: analysis.userId },
    });

    return NextResponse.json({
      ok: true,
      message: `Analysis "${analysis.documentTitle}" reset to PENDING for re-evaluation.`,
    });
  } catch (e) {
    return handleApiError("admin:retry", e);
  }
}
