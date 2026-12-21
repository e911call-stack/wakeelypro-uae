import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import type { ReviewStatus } from "@prisma/client";

export const runtime = "nodejs";

const Schema = z.object({
  action: z.enum(["approve", "reject", "flag"]),
  notes: z.string().max(2000).optional(),
});

/**
 * POST /api/admin/analyses/[id]/review
 *
 * Approve, reject, or flag an AI analysis. Admin-only via requireAdmin().
 * Audited with before/after reviewStatus.
 *
 * The reviewer is always the authenticated session user — never trusted
 * from the request body (prevents audit-trail forgery).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("analysis:review");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_review:${session.id}`, { perMinute: 20, perHour: 100 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    const statusMap: Record<string, ReviewStatus> = {
      approve: "APPROVED",
      reject: "REJECTED",
      flag: "FLAGGED",
    };
    const newStatus = statusMap[parsed.data.action];

    const existing = await prisma.analysis.findUnique({
      where: { id },
      select: { id: true, reviewStatus: true, documentTitle: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (existing.reviewStatus === newStatus) {
      return NextResponse.json({ error: "already_done", message: `Already ${newStatus}` }, { status: 409 });
    }

    await prisma.analysis.update({
      where: { id },
      data: {
        reviewStatus: newStatus,
        reviewedById: session.id,
        reviewNotes: parsed.data.notes ?? null,
        reviewedAt: new Date(),
      },
    });

    await audit("analysis.reviewed", "Analysis", id, {
      actorId: session.id,
      ok: true,
      reasonCode: `analysis_${parsed.data.action}`,
      before: { reviewStatus: existing.reviewStatus },
      after: { reviewStatus: newStatus, notes: parsed.data.notes },
      metadata: { documentTitle: existing.documentTitle },
    });

    return NextResponse.json({
      ok: true,
      status: newStatus,
      message: `Analysis "${existing.documentTitle}" marked as ${newStatus}.`,
    });
  } catch (e) {
    return handleApiError("admin:review", e);
  }
}
