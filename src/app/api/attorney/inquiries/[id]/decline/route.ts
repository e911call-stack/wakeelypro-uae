import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({ reason: z.string().min(3).max(500) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const { id } = await params;

    const rl = await checkRateLimitAsync(`attorney_decline:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const lead = await prisma.lead.findFirst({ where: { id, lawyerId }, select: { id: true, status: true, userId: true } });
    if (!lead) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (lead.status !== "PENDING") return NextResponse.json({ error: "already_done" }, { status: 409 });

    await prisma.lead.update({ where: { id }, data: { status: "REJECTED", respondedAt: new Date() } });

    await audit("inquiry.declined", "Lead", id, {
      actorId: session.id, ok: true, reasonCode: "attorney_decline",
      before: { status: "PENDING" }, after: { status: "REJECTED" },
      metadata: { lawyerId, clientId: lead.userId, reason: parsed.data.reason },
    });

    return NextResponse.json({ ok: true, message: "Inquiry declined." });
  } catch (e) { return handleApiError("attorney:decline", e); }
}
