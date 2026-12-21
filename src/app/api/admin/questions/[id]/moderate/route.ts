import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  action: z.enum(["approve", "flag", "remove"]),
  notes: z.string().max(1000).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session } = await requireAdmin();
    const { id } = await params;

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_action" }, { status: 400 });
    }
    const { action, notes: parsedNotes } = parsed.data;
    const notes = parsedNotes ?? null;

    let moderationStatus: "ok" | "pending_review" | "flagged" | "removed";
    let questionStatus: string | undefined;

    if (action === "approve") {
      moderationStatus = "ok";
    } else if (action === "flag") {
      moderationStatus = "flagged";
      questionStatus = "moderated";
    } else {
      moderationStatus = "removed";
      questionStatus = "moderated";
    }

    const question = await prisma.legalQuestion.findUnique({
      where: { id },
      select: { id: true, userId: true, title: true },
    });
    if (!question) return NextResponse.json({ error: "not_found" }, { status: 404 });

    await prisma.legalQuestion.update({
      where: { id },
      data: {
        moderationStatus,
        ...(questionStatus ? { status: questionStatus as never } : {}),
      },
    });

    await audit("question.moderated", "LegalQuestion", id, { actorId: session.id, action, notes });

    await notify({
      userId: question.userId,
      kind: "moderation_action",
      title: action === "approve" ? "تمت الموافقة على سؤالك القانوني" : "تم تعديل حالة سؤالك القانوني",
      body: notes ?? question.title,
      link: `/questions/${id}`,
      metadata: { questionId: id, action, notes },
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError("admin-questions.moderate", e);
  }
}
