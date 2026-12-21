import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { canAnswerQuestion } from "@/lib/legal/qa";
import { recalculateLawyerReputation } from "@/lib/legal/matching";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  body: z.string().trim(),
  disclaimer: z.string().max(1000).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    // Feature flag — admin can disable public Q&A platform-wide.
    if (!(await isFeatureEnabled("public_qa"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "public_qa" },
        { status: 503 },
      );
    }

    const session = await requireSession();
    if (!canAnswerQuestion(session.role, session.lawyerId)) {
      return NextResponse.json({ error: "lawyer_only" }, { status: 403 });
    }

    const { id: questionId } = await params;
    // F7: async fail-closed limiter (Upstash-backed in production).
    const denied = await enforceRateLimit(req, {
      bucket: "legal-answer",
      identity: session.id,
      perMinute: 5,
      perHour: 30,
    });
    if (denied) return denied;

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "answer_too_short", min: 30 }, { status: 400 });
    const { body: answerBody, disclaimer } = parsed.data;

    if (answerBody.length < 30) return NextResponse.json({ error: "answer_too_short", min: 30 }, { status: 400 });
    if (answerBody.length > 16000) return NextResponse.json({ error: "answer_too_long", max: 16000 }, { status: 400 });

    const question = await prisma.legalQuestion.findUnique({
      where: { id: questionId },
      select: { id: true, userId: true, visibility: true, status: true, moderationStatus: true, practiceAreaId: true, jurisdictionId: true },
    });
    if (!question) return NextResponse.json({ error: "question_not_found" }, { status: 404 });
    if (question.moderationStatus === "removed") return NextResponse.json({ error: "question_removed" }, { status: 400 });

    const lawyer = await prisma.lawyerProfile.findUnique({ where: { userId: session.id }, select: { id: true, verified: true } });
    if (!lawyer) return NextResponse.json({ error: "lawyer_profile_not_found" }, { status: 403 });
    if (!lawyer.verified) return NextResponse.json({ error: "lawyer_not_verified" }, { status: 403 });

    // NOTE: @@unique([questionId, lawyerId]) was removed when lawyerId became
    // nullable (AI answers have lawyerId=null). Use findFirst instead of findUnique.
    const existing = await prisma.legalAnswer.findFirst({
      where: { questionId, lawyerId: lawyer.id },
      select: { id: true },
    });
    if (existing) return NextResponse.json({ error: "already_answered" }, { status: 409 });

    const answer = await prisma.legalAnswer.create({
      data: {
        questionId,
        lawyerId: lawyer.id,
        userId: session.id,
        body: answerBody,
        disclaimer,
        language: "ar",
        jurisdictionId: question.jurisdictionId,
        moderationStatus: "ok",
      },
    });

    await prisma.legalQuestion.update({
      where: { id: questionId },
      data: { answerCount: { increment: 1 }, status: "answered" },
    });

    void recalculateLawyerReputation(lawyer.id);

    await notify({
      userId: question.userId,
      kind: "new_answer",
      title: "تمت الإجابة على سؤالك القانوني",
      body: answerBody.slice(0, 120),
      link: `/questions/${questionId}`,
      metadata: { answerId: answer.id, lawyerId: lawyer.id },
    });

    return NextResponse.json({ answer }, { status: 201 });
  } catch (e) {
    return handleApiError("legal-answers.create", e);
  }
}
