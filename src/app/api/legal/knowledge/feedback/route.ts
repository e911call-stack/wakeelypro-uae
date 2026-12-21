import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recordFeedback, getFeedbackSummary } from "@/lib/legal/knowledge/gaps";
import { requireSession } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";

/** Spec §45: User feedback on Q&A */

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  questionId: z.string().min(1).max(100),
  helpful: z.boolean(),
  missingInfo: z.string().max(1000).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(request, { bucket: "knowledge-feedback", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;
    const parsed = Schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "questionId and helpful are required" }, { status: 400 });
    }
    const { questionId, helpful, missingInfo } = parsed.data;

    const feedback = await recordFeedback({
      questionId,
      userId: session.id,
      helpful,
      missingInfo,
    });

    return NextResponse.json({ ok: true, feedbackId: feedback.id });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[feedback] error:", error);
    return NextResponse.json({ error: "Failed to record feedback" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const questionId = searchParams.get("questionId");
  if (!questionId) {
    return NextResponse.json({ error: "questionId is required" }, { status: 400 });
  }
  const summary = await getFeedbackSummary(questionId);
  return NextResponse.json(summary);
}
