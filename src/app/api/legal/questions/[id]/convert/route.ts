import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  serviceSlug: z.string().min(1).max(200),
  lawyerId: z.string().max(100).optional(),
  note: z.string().max(2000).optional(),
});

/**
 * POST /api/legal/questions/[id]/convert
 * Convert a Q&A into a LegalMatter with a serviceId. Closes the Q&A → service
 * loop (Decision §9).
 *
 * Input: { serviceSlug: string, lawyerId?: string, note?: string }
 * Output: { matter: { id, serviceId, status } }
 *
 * The question's status is set to "lawyer_contacted" (existing enum value).
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "question-convert", identity: session.id, perMinute: 5, perHour: 20 });
    if (denied) return denied;
    const { id: questionId } = await params;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "serviceSlug required" }, { status: 400 });
    }
    const { serviceSlug, lawyerId, note } = parsed.data;

    // 1. Verify the question exists and the user owns it
    const question = await prisma.legalQuestion.findUnique({
      where: { id: questionId },
      select: {
        id: true,
        userId: true,
        title: true,
        originalQuestion: true,
        practiceAreaId: true,
        jurisdictionId: true,
        aiSummary: true,
        status: true,
      },
    });
    if (!question) return NextResponse.json({ error: "question_not_found" }, { status: 404 });
    if (question.userId !== session.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });

    // 2. Resolve the service
    const service = await prisma.service.findUnique({
      where: { slug: serviceSlug },
      select: { id: true, isActive: true, deliveryMode: true, nameAr: true, nameEn: true },
    });
    if (!service) return NextResponse.json({ error: "service_not_found" }, { status: 404 });
    if (!service.isActive) return NextResponse.json({ error: "service_not_active" }, { status: 400 });
    if (service.deliveryMode === "unknown") {
      return NextResponse.json({ error: "service_delivery_mode_not_set" }, { status: 400 });
    }

    // 3. If lawyerId provided, verify it exists
    if (lawyerId) {
      const lawyer = await prisma.lawyerProfile.findUnique({
        where: { id: lawyerId },
        select: { id: true, verified: true },
      });
      if (!lawyer) return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });
      if (!lawyer.verified) return NextResponse.json({ error: "lawyer_not_verified" }, { status: 400 });
    }

    // 4. Create the matter
    const facts = `${question.title}\n\n${question.originalQuestion}${note ? `\n\nملاحظة: ${note}` : ""}`;
    const matter = await prisma.legalMatter.create({
      data: {
        title: `${service.nameAr} — ${question.title.slice(0, 60)}`,
        clientId: session.id,
        serviceId: service.id,
        lawyerId: lawyerId ?? null,
        status: lawyerId ? "lawyer_assigned" : "new_matter",
        facts,
        aiAnalysis: question.aiSummary,
        practiceAreaId: question.practiceAreaId,
        jurisdictionId: question.jurisdictionId,
      },
    });

    // 5. Update question status
    await prisma.legalQuestion.update({
      where: { id: questionId },
      data: { status: "lawyer_contacted" },
    });

    // 6. Create a conversation if a lawyer is assigned
    if (lawyerId) {
      try {
        await prisma.conversation.create({
          data: {
            kind: "matter",
            clientUserId: session.id,
            lawyerId,
            matterId: matter.id,
          },
        });
      } catch {
        // Non-fatal
      }
    }

    // 7. Audit + notify
    await audit("matter.created", "LegalMatter", matter.id, {
      actorId: session.id,
      reasonCode: "question_converted_to_service",
      before: { questionStatus: question.status },
      after: { matterId: matter.id, serviceId: service.id, questionStatus: "lawyer_contacted" },
    });

    await notify({
      userId: session.id,
      kind: "new_lead",
      title: "تم إنشاء قضية جديدة",
      body: `${service.nameAr} — سيتم توكيل محامٍ قريباً`,
      link: `/matters/${matter.id}`,
      metadata: { matterId: matter.id, serviceId: service.id, questionId },
    });

    return NextResponse.json({
      matter: { id: matter.id, serviceId: service.id, status: matter.status },
    }, { status: 201 });
  } catch (e) {
    return handleApiError("legal-questions.convert", e);
  }
}
