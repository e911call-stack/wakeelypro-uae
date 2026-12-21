import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * POST /api/admin/documents/[id]/reprocess
 *
 * Resets a FAILED document's status to PENDING so the analysis pipeline
 * can retry it. This doesn't re-trigger the analysis directly — the next
 * time the user (or an admin) hits /api/analyze with the same documentId,
 * it'll re-run.
 *
 * For now, this is a status reset + audit log. A future Phase 7 enhancement
 * would queue a background job to re-run the AI analysis automatically.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("documents:manage");
    const { id: docId } = await params;

    const rl = await checkRateLimitAsync(`admin_reprocess:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const doc = await prisma.document.findUnique({
      where: { id: docId },
      select: { id: true, title: true, status: true, userId: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (doc.status !== "FAILED") {
      return NextResponse.json(
        { error: "already_done", message: "Document is not in FAILED state" },
        { status: 409 },
      );
    }

    await prisma.document.update({
      where: { id: docId },
      data: { status: "PENDING" },
    });

    await audit("document.reprocess_requested", "Document", docId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_reprocess",
      before: { status: doc.status },
      after: { status: "PENDING" },
      metadata: { docTitle: doc.title, userId: doc.userId },
    });

    return NextResponse.json({
      ok: true,
      message: `Document "${doc.title}" reset to PENDING. The analysis pipeline will retry.`,
    });
  } catch (e) {
    return handleApiError("admin:doc-reprocess", e);
  }
}
