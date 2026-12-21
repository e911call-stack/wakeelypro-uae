import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifySessionStrict } from "@/lib/session-server";
import { assertSessionFresh } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-error";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const denied = await enforceRateLimit(req, { bucket: "lead-patch", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;

    const { id } = await params;
    const body = await req.json();
    const Schema = z.object({
      status: z.enum(["ACCEPTED", "REJECTED", "CONVERTED"]),
      counterOffer: z.number().optional(),
    });
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    if (!process.env.DATABASE_URL) {
      return NextResponse.json({ error: "not_available", message: "Database not configured" }, { status: 503 });
    }

    // Verify the lead belongs to this lawyer
    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Only the assigned lawyer or an admin can update.
    // C4: decide on the LIVE role from the DB, not the 7-day JWT claim.
    const fresh = await assertSessionFresh(session);
    if (!fresh.ok) return fresh.response;
    if (fresh.liveRole === "ADMIN") {
      if (fresh.twoFactorEnabled && !session.twoFaDone) {
        return NextResponse.json({ error: "2fa_required" }, { status: 403 });
      }
    } else if (fresh.liveRole !== "LAWYER") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    } else {
      const lawyerProfile = await prisma.lawyerProfile.findUnique({
        where: { userId: session.id },
        select: { id: true, verified: true },
      });
      if (!lawyerProfile || !lawyerProfile.verified || lawyerProfile.id !== lead.lawyerId) {
        // 404 (not 403) — avoid confirming the lead exists to non-owners.
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }
    }

    const updated = await prisma.lead.update({
      where: { id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.status === "ACCEPTED" ? { respondedAt: new Date() } : {}),
        ...(parsed.data.status === "CONVERTED" ? { convertedAt: new Date() } : {}),
      },
    });

    return NextResponse.json({ ok: true, status: updated.status });
  } catch (e: unknown) {
    return handleApiError("leads:patch", e);
  }
}