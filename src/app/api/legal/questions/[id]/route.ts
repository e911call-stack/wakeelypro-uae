import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { incrementQuestionViews, userOwnsQuestion } from "@/lib/legal/qa";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation. The status whitelist (§5.9)
// now lives in the schema.
const PatchSchema = z.object({
  visibility: z.enum(["public_q", "private_q", "ai_only"]).optional(),
  status: z.enum([
    "draft", "submitted", "ai_processing", "awaiting_user_info",
    "open_for_answers", "answered", "lawyer_contacted", "resolved",
  ]).optional(),
  title: z.string().min(5).max(200).optional(),
});

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: idOrSlug } = await params;
    const url = new URL(req.url);
    const by = url.searchParams.get("by") === "slug" ? "slug" : "id";

    const question = await prisma.legalQuestion.findFirst({
      where: by === "slug" ? { slug: idOrSlug } : { id: idOrSlug },
      include: {
        practiceArea: true,
        jurisdiction: true,
        user: { select: { id: true, name: true } },
        answers: {
          orderBy: { isAccepted: "desc" },
          include: {
            lawyer: {
              include: {
                user: { select: { name: true } },
                lawyerReputation: { select: { score: true, responseRate: true } },
              },
            },
          },
        },
      },
    });

    if (!question) return NextResponse.json({ error: "not_found" }, { status: 404 });

    if (question.visibility !== "public_q") {
      const session = await requireSession();
      const isOwner = question.userId === session.id;
      const isAdmin = session.role === "ADMIN";
      const isAssignedLawyer = false;
      if (!isOwner && !isAdmin && !isAssignedLawyer) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
    }

    if (question.moderationStatus === "removed" || question.moderationStatus === "flagged") {
      const session = await requireSession().catch(() => null);
      const isAdmin = session?.role === "ADMIN";
      const isOwner = session?.id === question.userId;
      if (!isAdmin && !isOwner) {
        return NextResponse.json({ error: "moderated" }, { status: 451 });
      }
    }

    void incrementQuestionViews(question.id);
    return NextResponse.json({ question });
  } catch (e) {
    return handleApiError("legal-questions.get", e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "question-patch", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const { id } = await params;
    const owns = await userOwnsQuestion(session.id, id);
    if (!owns && session.role !== "ADMIN") {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const parsed = PatchSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    const updates: Record<string, unknown> = {};
    if (parsed.data.visibility) updates.visibility = parsed.data.visibility;
    if (parsed.data.status) updates.status = parsed.data.status;
    if (parsed.data.title) updates.title = parsed.data.title;

    if (Object.keys(updates).length === 0) return NextResponse.json({ error: "no_updates" }, { status: 400 });

    const updated = await prisma.legalQuestion.update({
      where: { id },
      data: updates,
      select: { id: true, slug: true, visibility: true, status: true },
    });
    return NextResponse.json({ question: updated });
  } catch (e) {
    return handleApiError("legal-questions.patch", e);
  }
}
