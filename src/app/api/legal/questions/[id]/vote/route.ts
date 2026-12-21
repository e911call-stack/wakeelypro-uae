import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { voteOnQuestion } from "@/lib/legal/qa";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation — anything other than -1 counts as +1
const Schema = z.object({
  value: z.number().int().optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "question-vote", identity: session.id, perMinute: 20, perHour: 120 });
    if (denied) return denied;
    const { id } = await params;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    const value: 1 | -1 = parsed.success && parsed.data.value === -1 ? -1 : 1;
    const result = await voteOnQuestion(id, session.id, value);
    return NextResponse.json(result);
  } catch (e) {
    return handleApiError("legal-questions.vote", e);
  }
}
