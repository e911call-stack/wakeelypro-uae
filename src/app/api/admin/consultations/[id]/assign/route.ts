import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  lawyerId: z.string(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();

    const { id } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { lawyerId } = parsed.data;

    const consultation = await prisma.consultation.findUnique({ where: { id } });
    if (!consultation) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (consultation.status !== "PAID") {
      return NextResponse.json({ error: "invalid_status", status: consultation.status }, { status: 400 });
    }

    // Verify the lawyer exists and has a lawyer role
    const lawyer = await prisma.lawyerProfile.findUnique({ where: { id: lawyerId } });
    if (!lawyer) {
      return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
    }

    // H6 (audit Sprint 3): atomic status precondition — only assigns if the
    // consultation is STILL 'PAID' at write time. Two admins racing to
    // assign different lawyers can no longer both succeed (last one used to
    // silently overwrite the first).
    const updated = await prisma.consultation.updateMany({
      where: { id, status: "PAID" },
      data: { lawyerId, status: "ASSIGNED" },
    });
    if (updated.count === 0) {
      return NextResponse.json({ error: "status_changed" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, status: "ASSIGNED", lawyerId });
  } catch (e: unknown) {
    return handleApiError("admin:consultations:assign", e);
  }
}
