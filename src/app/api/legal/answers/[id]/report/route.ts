import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { reportContent } from "@/lib/legal/qa";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  reason: z.string().trim().min(1).max(100).default("other"),
  details: z.string().max(1000).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "answer-report", identity: session.id, perMinute: 5, perHour: 30 });
    if (denied) return denied;
    const { id: answerId } = await params;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const { reason, details } = parsed.data;
    const result = await reportContent(session.id, "LegalAnswer", answerId, reason, details);
    if (!result.ok) return NextResponse.json({ error: "report_failed" }, { status: 500 });
    return NextResponse.json({ reportId: result.reportId });
  } catch (e) {
    return handleApiError("legal-answers.report", e);
  }
}
