import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";
const Schema = z.object({ conversationId: z.string(), body: z.string().min(1).max(10000) });

export async function POST(req: NextRequest) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const body = await req.json().catch(() => null);
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const rl = await checkRateLimitAsync(`attorney_msg:${session.id}`, { perMinute: 20, perHour: 100 });
    if (!rl.allowed) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });
    const conv = await prisma.conversation.findFirst({ where: { id: parsed.data.conversationId, lawyerId } });
    if (!conv) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const msg = await prisma.message.create({ data: { conversationId: parsed.data.conversationId, senderId: session.id, body: parsed.data.body } });
    await prisma.conversation.update({ where: { id: parsed.data.conversationId }, data: { lastMessageAt: new Date() } });
    await audit("message.sent", "Message", msg.id, { actorId: session.id, ok: true, reasonCode: "attorney_message" });
    return NextResponse.json({ ok: true });
  } catch (e) { return handleApiError("attorney:msg-send", e); }
}
