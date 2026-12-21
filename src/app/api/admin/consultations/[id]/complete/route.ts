import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireFreshRole } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  attorneyNotes: z.string().min(10),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Only ADMIN or the assigned lawyer can complete.
    // C4 follow-up (Sprint 2): fresh DB role check — re-reads User.role
    // from the DB so a downgrade/revocation takes effect immediately.
    const { session } = await requireFreshRole("ADMIN", "LAWYER");

    const { id } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { attorneyNotes } = parsed.data;

    const consultation = await prisma.consultation.findUnique({
      where: { id },
      include: { payment: { select: { status: true } } },
    });
    if (!consultation) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (consultation.status !== "ASSIGNED") {
      return NextResponse.json({ error: "invalid_status", status: consultation.status }, { status: 400 });
    }

    // A refunded / refund-pending payment must not be "completed" as delivered.
    // (Sprint 6 / Claude-review patch: closes the gap where an ASSIGNED
    // consultation with a FAILED, PENDING or REFUND_PENDING payment could
    // still be marked COMPLETED and the lawyer notes delivered.)
    if (consultation.payment?.status !== "PAID") {
      return NextResponse.json({ error: "payment_not_settled" }, { status: 409 });
    }

    // If the user is a lawyer (not admin), verify they are the assigned lawyer
    // (session.role is the LIVE DB role — requireFreshRole() re-reads it).
    if (session.role === "LAWYER") {
      const profile = await prisma.lawyerProfile.findUnique({ where: { userId: session.id } });
      if (!profile || profile.id !== consultation.lawyerId) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
    }

    // H6 (audit Sprint 3): atomic status precondition — only completes if
    // the consultation is STILL 'ASSIGNED' at write time, so a concurrent
    // state change can never be overwritten by COMPLETED.
    const updated = await prisma.consultation.updateMany({
      where: { id, status: "ASSIGNED" },
      data: { attorneyNotes, status: "COMPLETED", completedAt: new Date() },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: "COMPLETED" });
  } catch (e: unknown) {
    return handleApiError("admin:consultations:complete", e);
  }
}
