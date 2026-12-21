import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { notify } from "@/lib/notifications";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

const MATTER_STATUS_ENUM = z.enum([
  "intake",
  "matched",
  "in_progress",
  "lawyer_review",
  "client_review",
  "resolved",
  "closed",
  "cancelled",
]);

const PatchSchema = z.object({
  lawyerId: z.string().nullable().optional(),
  status: MATTER_STATUS_ENUM.optional(),
  notes: z.string().max(5000).optional(),
  aiAnalysis: z.string().max(20000).optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await params;

    const matter = await prisma.legalMatter.findUnique({
      where: { id },
      include: {
        documents: true,
        practiceArea: true,
        jurisdiction: true,
        service: {
          select: {
            id: true,
            slug: true,
            nameAr: true,
            nameEn: true,
            priceAed: true,
            deliveryMode: true,
            category: true,
          },
        },
        client: { select: { id: true, name: true, phone: true } },
        lawyer: { include: { user: { select: { name: true } }, lawyerReputation: { select: { score: true } } } },
        conversations: { include: { messages: { take: 1, orderBy: { createdAt: "desc" } } } },
        workflow: {
          include: {
            currentStep: { select: { id: true, nameAr: true, nameEn: true, status: true } },
            steps: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                sortOrder: true,
                nameAr: true,
                nameEn: true,
                status: true,
                completedAt: true,
                assignedToUserId: true,
              },
            },
          },
        },
      },
    });
    if (!matter) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const isClient = matter.clientId === session.id;
    const isAssignedLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isAssignedLawyer && !isAdmin) {
      // 404 (not 403) — avoid confirming the matter exists to non-owners.
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return NextResponse.json({ matter });
  } catch (e) {
    return handleApiError("legal-matters.get", e);
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await params;

    const matter = await prisma.legalMatter.findUnique({
      where: { id },
      select: { id: true, title: true, clientId: true, lawyerId: true, status: true },
    });
    if (!matter) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const isClient = matter.clientId === session.id;
    const isAssignedLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isAssignedLawyer && !isAdmin) {
      // 404 (not 403) — avoid confirming the matter exists to non-owners.
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = PatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;
    const updates: Record<string, unknown> = {};

    if (data.lawyerId !== undefined && isAdmin) {
      updates.lawyerId = data.lawyerId || null;
      if (data.lawyerId) {
        const lawyerProfile = await prisma.lawyerProfile.findUnique({
          where: { id: data.lawyerId },
          select: { userId: true, verified: true },
        });
        if (lawyerProfile && !lawyerProfile.verified) {
          return NextResponse.json({ error: "lawyer_not_verified" }, { status: 400 });
        }
        if (lawyerProfile) {
          await notify({
            userId: lawyerProfile.userId,
            kind: "matched_lawyer",
            title: "تم إسناد قضية جديدة إليك",
            body: matter.title || "قضية جديدة",
            link: `/matters/${id}`,
            metadata: { matterId: id },
          });
        }
      }
    }
    if (data.status) {
      // Status transition gating: only the assigned lawyer or admin can
      // resolve/close a matter. Previously a citizen could mark their own
      // matter as "resolved" and skip lawyer review.
      const isClosureStatus = data.status === "closed" || data.status === "resolved";
      if (isClosureStatus && !isAssignedLawyer && !isAdmin) {
        return NextResponse.json({ error: "forbidden_status_transition" }, { status: 403 });
      }
      updates.status = data.status;
      if (isClosureStatus) {
        updates.closedAt = new Date();
      }
    }
    if (typeof data.notes === "string") updates.notes = data.notes;
    if (typeof data.aiAnalysis === "string") updates.aiAnalysis = data.aiAnalysis;

    if (Object.keys(updates).length === 0) return NextResponse.json({ error: "no_updates" }, { status: 400 });

    const updated = await prisma.legalMatter.update({
      where: { id },
      data: updates,
      select: { id: true, status: true, lawyerId: true },
    });

    await audit("matter.updated", "LegalMatter", id, { actorId: session.id, updates: updates as object });

    return NextResponse.json({ matter: updated });
  } catch (e) {
    return handleApiError("legal-matters.patch", e);
  }
}
