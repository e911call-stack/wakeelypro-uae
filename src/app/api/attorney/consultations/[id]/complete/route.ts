import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";
const Schema = z.object({ notes: z.string().max(10000).optional() });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(req, { bucket: "attorney-consult-complete", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const { id } = await params;
    const body = await req.json().catch(() => ({})); const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const consult = await prisma.consultation.findFirst({ where: { id, lawyerId }, select: { id: true, status: true, payment: { select: { status: true } } } });
    if (!consult) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (consult.status === "COMPLETED") return NextResponse.json({ error: "already_done" }, { status: 409 });
    // Mirror the admin route: only an ASSIGNED consultation can be completed
    // (previously any non-COMPLETED status — e.g. REQUESTED/unpaid — passed).
    if (consult.status !== "ASSIGNED") return NextResponse.json({ error: "invalid_status", status: consult.status }, { status: 400 });
    // Never deliver a "completed" service against a payment that was refunded
    // or is awaiting refund.
    if (consult.payment?.status !== "PAID") return NextResponse.json({ error: "payment_not_settled" }, { status: 409 });
    // H6: atomic precondition so concurrent completes can't overwrite each other.
    const done = await prisma.consultation.updateMany({
      where: { id, lawyerId, status: "ASSIGNED" },
      data: { status: "COMPLETED", completedAt: new Date(), attorneyNotes: parsed.data.notes ?? undefined },
    });
    if (done.count === 0) return NextResponse.json({ error: "status_changed" }, { status: 409 });
    await audit("consultation.completed", "Consultation", id, { actorId: session.id, ok: true, reasonCode: "attorney_complete", before: { status: consult.status }, after: { status: "COMPLETED" } });
    return NextResponse.json({ ok: true, message: "Consultation completed." });
  } catch (e) { return handleApiError("attorney:consult-complete", e); }
}
