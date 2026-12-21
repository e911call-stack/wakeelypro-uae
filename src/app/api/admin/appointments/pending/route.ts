import {NextResponse} from "next/server";
import {requireAdmin} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {handleApiError} from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET() {
  try {
    // C4 follow-up (Sprint 2): fresh DB role check via requireAdmin() —
    // re-reads User.role from the DB (the JWT role claim can be up to 7
    // days stale after a downgrade/suspend) and enforces sessionVersion +
    // revocation. On failure it redirects (NEXT_REDIRECT), matching the
    // other migrated admin routes.
    await requireAdmin();

    const _now = new Date();
    const appointments = await prisma.appointment.findMany({
      where: { status: "PENDING_PAYMENT" },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({
      appointments: appointments.map((a) => ({
        id: a.id,
        clientUserId: a.clientUserId,
        lawyerProfileId: a.lawyerProfileId,
        startAt: a.startAt.toISOString(),
        endAt: a.endAt.toISOString(),
        status: a.status,
        paymentRef: a.paymentRef,
        matterType: a.matterType,
      })),
    });
  } catch (e: unknown) {
    return handleApiError("admin:appointments:pending", e);
  }
}
