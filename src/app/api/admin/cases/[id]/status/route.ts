import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import type { MatterStatus } from "@prisma/client";

export const runtime = "nodejs";

const VALID_STATUSES: MatterStatus[] = [
  "new_matter", "intake", "awaiting_documents", "lawyer_requested",
  "lawyer_assigned", "consultation_scheduled", "active", "resolved", "closed",
];

const Schema = z.object({
  status: z.enum(VALID_STATUSES as [string, ...string[]]),
  reason: z.string().min(3).max(500).optional(),
});

/**
 * POST /api/admin/cases/[id]/status
 *
 * Changes a LegalMatter's status. Audited with before/after.
 *
 * If the status is 'closed' or 'resolved', closedAt is set to now().
 * Never destroys history — the audit log records the previous status.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("cases:write");
    const { id: caseId } = await params;

    const rl = await checkRateLimitAsync(`admin_case_status:${session.id}`, { perMinute: 20, perHour: 100 });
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

    const newStatus = parsed.data.status as MatterStatus;

    const matter = await prisma.legalMatter.findUnique({
      where: { id: caseId },
      select: { id: true, title: true, status: true, closedAt: true },
    });
    if (!matter) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (matter.status === newStatus) {
      return NextResponse.json({ error: "already_done", message: `Status is already ${newStatus}` }, { status: 409 });
    }

    const updateData: { status: MatterStatus; closedAt?: Date | null } = { status: newStatus };
    const isClosing = newStatus === "closed" || newStatus === "resolved";
    if (isClosing) {
      updateData.closedAt = new Date();
    } else if (matter.closedAt) {
      // Reopening — clear closedAt.
      updateData.closedAt = null;
    }

    await prisma.legalMatter.update({
      where: { id: caseId },
      data: updateData,
    });

    await audit("case.status_changed", "LegalMatter", caseId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_status_change",
      before: { status: matter.status, closedAt: matter.closedAt?.toISOString() ?? null },
      after: { status: newStatus, closedAt: updateData.closedAt?.toISOString() ?? null },
      metadata: { caseTitle: matter.title, reason: parsed.data.reason },
    });

    return NextResponse.json({
      ok: true,
      message: `Case "${matter.title}" status changed to ${newStatus}.`,
    });
  } catch (e) {
    return handleApiError("admin:case-status", e);
  }
}
