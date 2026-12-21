import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { extractIntake, auditIntakeEvent } from "@/lib/legal/intake";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation — max bound is new: the answer
// previously went unbounded into the DB and into the paid Gemini prompt.
const Schema = z.object({
  answer: z.string().trim().min(1).max(4000),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id: intakeId } = await params;

    // F7: answer triggers a paid Gemini extraction call — enforce via the
    // async limiter (Upstash-backed in production; the sync variant could
    // not enforce a real limit across serverless instances).
    const denied = await enforceRateLimit(req, {
      bucket: "legal-intake-answer",
      identity: session.id,
      perMinute: 10,
      perHour: 60,
    });
    if (denied) return denied;

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "answer_required" }, { status: 400 });
    const { answer } = parsed.data;

    const intake = await prisma.legalIntake.findUnique({
      where: { id: intakeId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!intake) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (intake.userId !== session.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    if (intake.status !== "in_progress") return NextResponse.json({ error: "intake_closed" }, { status: 400 });

    await prisma.legalIntakeMessage.create({
      data: { intakeId, userId: session.id, role: "user", content: answer },
    });

    const history = intake.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
    history.push({ role: "user", content: answer });

    const fullText = `${intake.rawText}\n\n${history
      .filter((m) => m.role === "user")
      .map((m) => m.content)
      .join("\n")}`;

    const { structured, followUp } = await extractIntake(fullText, history.slice(0, -1));

    await prisma.legalIntake.update({
      where: { id: intakeId },
      data: {
        structured: structured as unknown as object,
        pendingQuestion: followUp?.question ?? null,
        pendingQuestionId: followUp?.field ?? null,
        confidence: structured.confidence,
      },
    });

    if (followUp) {
      await prisma.legalIntakeMessage.create({
        data: {
          intakeId,
          userId: session.id,
          role: "assistant",
          content: followUp.question,
          metadata: { field: followUp.field, reason: followUp.reason } as object,
        },
      });
    }

    await auditIntakeEvent("intake.answer", intakeId, session.id, {
      hasFollowUp: Boolean(followUp),
      confidence: structured.confidence,
    });

    return NextResponse.json({ intakeId, structured, followUp, ready: !followUp });
  } catch (e) {
    return handleApiError("legal-intake.answer", e);
  }
}
