import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { extractIntake, auditIntakeEvent } from "@/lib/legal/intake";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  text: z.string().trim(),
  language: z.enum(["ar", "en"]).default("ar"),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    // Sprint 5: async limiter (shared across instances via Upstash). STAYS
    // fail-closed on backend outage — each intake burns paid AI quota
    // (extractIntake), same class as /api/analyze.
    const rl = await checkRateLimitAsync(`legal-intake:${session.id}`, { perMinute: 5, perHour: 30 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "text_too_short", min: 10 }, { status: 400 });
    const { text, language } = parsed.data;

    if (text.length < 10) return NextResponse.json({ error: "text_too_short", min: 10 }, { status: 400 });
    if (text.length > 8000) return NextResponse.json({ error: "text_too_long", max: 8000 }, { status: 400 });

    const intake = await prisma.legalIntake.create({
      data: {
        userId: session.id,
        status: "in_progress",
        language,
        rawText: text,
        promptVersion: "legal_intake_v1",
        safetyFlags: [],
      },
    });

    await prisma.legalIntakeMessage.create({
      data: { intakeId: intake.id, userId: session.id, role: "user", content: text },
    });

    const { structured, followUp } = await extractIntake(text, []);

    await prisma.legalIntake.update({
      where: { id: intake.id },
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
          intakeId: intake.id,
          userId: session.id,
          role: "assistant",
          content: followUp.question,
          metadata: { field: followUp.field, reason: followUp.reason } as object,
        },
      });
    }

    await auditIntakeEvent("intake.started", intake.id, session.id, { hasFollowUp: Boolean(followUp) });

    return NextResponse.json({ intakeId: intake.id, structured, followUp, ready: !followUp });
  } catch (e) {
    return handleApiError("legal-intake.create", e);
  }
}
