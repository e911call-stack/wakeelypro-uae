import {NextRequest, NextResponse} from "next/server";
import {prisma} from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import {audit} from "@/lib/audit";
import {handleApiError} from "@/lib/api-error";
import {checkRateLimitAsync} from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const { id } = await params;

    const rl = await checkRateLimitAsync(`attorney_accept:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });

    const lead = await prisma.lead.findFirst({ where: { id, lawyerId }, select: { id: true, status: true, userId: true, message: true } });
    if (!lead) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (lead.status !== "PENDING") return NextResponse.json({ error: "already_done" }, { status: 409 });

    await prisma.lead.update({ where: { id }, data: { status: "ACCEPTED", respondedAt: new Date() } });

    await audit("inquiry.accepted", "Lead", id, {
      actorId: session.id, ok: true, reasonCode: "attorney_accept",
      before: { status: "PENDING" }, after: { status: "ACCEPTED" },
      metadata: { lawyerId, clientId: lead.userId },
    });

    return NextResponse.json({ ok: true, message: "Inquiry accepted." });
  } catch (e) { return handleApiError("attorney:accept", e); }
}
