import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({ body: z.string().min(20).max(10000) });

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const { id: questionId } = await params;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const rl = await checkRateLimitAsync(`attorney_answer:${session.id}`, { perMinute: 5, perHour: 20 });
    if (!rl.allowed) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });

    // Only admin-verified lawyers may publish answers.
    const profile = await prisma.lawyerProfile.findUnique({ where: { id: lawyerId }, select: { verified: true } });
    if (!profile?.verified) {
      return NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 });
    }

    const question = await prisma.legalQuestion.findUnique({ where: { id: questionId }, select: { id: true, status: true } });
    if (!question) return NextResponse.json({ error: "not_found" }, { status: 404 });

    // Check if already answered by this lawyer
    const existing = await prisma.legalAnswer.findFirst({ where: { lawyerId, questionId } });
    if (existing) return NextResponse.json({ error: "already_answered" }, { status: 409 });

    const answer = await prisma.legalAnswer.create({
      data: {
        questionId, lawyerId, userId: session.id,
        body: parsed.data.body,
        disclaimer: "هذه الإجابة لأغراض إعلامية عامة فقط ولا تُنشئ علاقة محاماة. راجع محامياً مختصاً قبل اتخاذ أي إجراء. / This answer is for general informational purposes only and does not create an attorney-client relationship. Consult a licensed lawyer before taking any action.",
        answerType: "lawyer",
        language: "ar",
        publishedAt: new Date(),
      },
    });

    await audit("question.answered", "LegalAnswer", answer.id, {
      actorId: session.id, ok: true, reasonCode: "attorney_answer",
      metadata: { questionId, lawyerId },
    });

    return NextResponse.json({ ok: true, message: "Answer published." });
  } catch (e) { return handleApiError("attorney:answer", e); }
}
