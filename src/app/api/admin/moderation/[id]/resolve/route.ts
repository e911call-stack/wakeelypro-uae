import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  status: z.enum(["resolved", "dismissed", "escalated", "under_review"]),
  reason: z.string().min(3).max(500).optional(),
});

/**
 * POST /api/admin/moderation/[id]/resolve
 *
 * Changes a ContentReport's status: resolved, dismissed, escalated, or
 * under_review. Sets reviewedById + reviewedAt. Audited.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("moderation:write");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_moderation:${session.id}`, { perMinute: 20, perHour: 100 });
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

    const report = await prisma.contentReport.findUnique({
      where: { id },
      select: { id: true, status: true, entityType: true, entityId: true, reason: true },
    });
    if (!report) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await prisma.contentReport.update({
      where: { id },
      data: {
        status: parsed.data.status,
        reviewedById: session.id,
        reviewedAt: new Date(),
      },
    });

    await audit("moderation.resolved", "ContentReport", id, {
      actorId: session.id,
      ok: true,
      reasonCode: `moderation_${parsed.data.status}`,
      before: { status: report.status },
      after: { status: parsed.data.status, reason: parsed.data.reason },
      metadata: { entityType: report.entityType, entityId: report.entityId, reportReason: report.reason },
    });

    return NextResponse.json({
      ok: true,
      message: `Report marked as ${parsed.data.status}.`,
    });
  } catch (e) {
    return handleApiError("admin:moderation-resolve", e);
  }
}
