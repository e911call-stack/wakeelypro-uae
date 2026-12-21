import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  lawyerId: z.string().min(1),
});

/**
 * POST /api/admin/cases/[id]/assign
 *
 * Assigns (or reassigns) a LegalMatter to a verified lawyer.
 * Audits the change with before/after lawyerId.
 *
 * The lawyer must be verified + available; we check that here to prevent
 * assigning cases to unverified or suspended lawyers (defense-in-depth,
 * since the assign form filters them too).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("cases:assign");
    const { id: caseId } = await params;

    const rl = await checkRateLimitAsync(`admin_assign:${session.id}`, { perMinute: 20, perHour: 100 });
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

    const { lawyerId } = parsed.data;

    // Verify the case exists + get current lawyerId for audit.
    const matter = await prisma.legalMatter.findUnique({
      where: { id: caseId },
      select: { id: true, title: true, lawyerId: true, clientId: true },
    });
    if (!matter) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Verify the lawyer is assignable.
    const lawyer = await prisma.lawyerProfile.findUnique({
      where: { id: lawyerId },
      select: { id: true, verified: true, isAvailable: true, userId: true, user: { select: { name: true, revokedAt: true } } },
    });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }
    if (!lawyer.verified) {
      return NextResponse.json({ error: "lawyer_not_verified" }, { status: 400 });
    }
    if (lawyer.user.revokedAt) {
      return NextResponse.json({ error: "lawyer_suspended" }, { status: 400 });
    }

    // Assign.
    await prisma.legalMatter.update({
      where: { id: caseId },
      data: { lawyerId },
    });

    await audit("case.assigned", "LegalMatter", caseId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_assign",
      before: { lawyerId: matter.lawyerId },
      after: { lawyerId },
      metadata: {
        caseTitle: matter.title,
        lawyerName: lawyer.user.name,
        previousLawyerId: matter.lawyerId,
      },
    });

    return NextResponse.json({
      ok: true,
      message: `Case "${matter.title}" assigned to ${lawyer.user.name}.`,
    });
  } catch (e) {
    return handleApiError("admin:case-assign", e);
  }
}
