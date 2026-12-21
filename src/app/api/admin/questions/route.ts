import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { questionModerationWhere } from "@/lib/admin/question-moderation-filter";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50)));
    const cursor = url.searchParams.get("cursor");

    const where = questionModerationWhere(status);

    const questions = await prisma.legalQuestion.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        slug: true,
        title: true,
        originalQuestion: true,
        status: true,
        visibility: true,
        moderationStatus: true,
        answerCount: true,
        viewCount: true,
        helpfulCount: true,
        createdAt: true,
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
        user: { select: { id: true, name: true } },
      },
    });

    const nextCursor = questions.length > limit ? questions[limit - 1]?.id : null;
    return NextResponse.json({ questions: questions.slice(0, limit), nextCursor });
  } catch (e) {
    return handleApiError("admin-questions.list", e);
  }
}
