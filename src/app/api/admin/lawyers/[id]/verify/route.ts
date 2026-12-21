import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  verified: z.boolean(),
});

/**
 * POST /api/admin/lawyers/[id]/verify
 *
 * Approve (verified=true) or reject (verified=false) a lawyer's profile.
 * Admin-only via requireAdmin() (fresh role check). Audited.
 *
 * Rejecting a lawyer sets verified=false — they stay in the DB but their
 * profile won't appear in public search or accept leads. To fully suspend,
 * use the suspend endpoint (which sets revokedAt on the User).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requirePermission("lawyers:approve");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_verify_lawyer:${session.id}`, { perMinute: 20, perHour: 100 });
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

    const { verified } = parsed.data;

    const lawyer = await prisma.lawyerProfile.findUnique({
      where: { id },
      select: { id: true, barNumber: true, verified: true, userId: true, user: { select: { name: true } } },
    });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }

    if (lawyer.verified === verified) {
      return NextResponse.json({ error: "already_done", message: `Lawyer is already ${verified ? "verified" : "unverified"}` }, { status: 409 });
    }

    await prisma.lawyerProfile.update({
      where: { id },
      data: { verified },
    });

    await audit(
      verified ? "lawyer.verified" : "lawyer.rejected",
      "LawyerProfile",
      id,
      {
        actorId: session.id,
        ok: true,
        reasonCode: verified ? "lawyer_verified" : "lawyer_rejected",
        before: { verified: lawyer.verified },
        after: { verified },
        metadata: { barNumber: lawyer.barNumber, lawyerName: lawyer.user.name, userId: lawyer.userId },
      },
    );

    return NextResponse.json({
      ok: true,
      verified,
      lawyerId: id,
      message: `Lawyer ${lawyer.user.name} ${verified ? "verified" : "rejected"}.`,
    });
  } catch (e: unknown) {
    return handleApiError("admin:lawyers:verify", e);
  }
}
