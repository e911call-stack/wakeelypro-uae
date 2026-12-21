import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/session-server";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-error";
import { voteOnAnswer } from "@/lib/legal/qa";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  helpful: z.boolean().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id: answerId } = await params;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    const helpful = parsed.success ? (parsed.data.helpful ?? false) : false;

    // Rate-limit per user per answer to mitigate vote inflation in the
    // absence of an AnswerVote dedup table (see voteOnAnswer comment).
    // 1 vote per user per answer per hour, max 20/hour per user total.
    const perAnswerRl = await checkRateLimitAsync(`answer-vote:${session.id}:${answerId}`, {
      perMinute: 1,
      perHour: 1,
    }, { onBackendError: "in_memory" });
    if (!perAnswerRl.allowed) {
      return NextResponse.json(
        { error: "already_voted", retryAfter: perAnswerRl.retryAfter },
        { status: 429, headers: { "Retry-After": String(perAnswerRl.retryAfter ?? 3600) } },
      );
    }
    const userRl = await checkRateLimitAsync(`answer-vote-user:${session.id}`, { perMinute: 5, perHour: 20 }, { onBackendError: "in_memory" });
    if (!userRl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: userRl.retryAfter },
        { status: 429, headers: { "Retry-After": String(userRl.retryAfter ?? 60) } },
      );
    }

    const result = await voteOnAnswer(answerId, session.id, helpful);
    return NextResponse.json(result);
  } catch (e) {
    return handleApiError("legal-answers.vote", e);
  }
}
