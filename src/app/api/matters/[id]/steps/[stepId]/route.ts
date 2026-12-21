import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { isAllowedStepTransition, type MatterStepStatus } from "@/lib/matter-steps";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * GET /api/matters/[id]/steps/[stepId]
 * Get a single step with its tasks.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; stepId: string }> }) {
  try {
    const session = await requireSession();
    const { id: matterId, stepId } = await params;

    const matter = await prisma.legalMatter.findUnique({
      where: { id: matterId },
      select: { id: true, clientId: true, lawyerId: true },
    });
    if (!matter) return NextResponse.json({ error: "matter_not_found" }, { status: 404 });

    const isClient = matter.clientId === session.id;
    const isLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const step = await prisma.matterStep.findUnique({
      where: { id: stepId },
      include: {
        tasks: { orderBy: { createdAt: "asc" } },
        procedureStep: {
          select: {
            id: true,
            requiresDocumentUpload: true,
            requiresSignature: true,
            requiresNotary: true,
            estimatedHours: true,
            descriptionAr: true,
            descriptionEn: true,
          },
        },
      },
    });
    if (!step) return NextResponse.json({ error: "step_not_found" }, { status: 404 });

    // Verify the step belongs to this matter's workflow
    const workflow = await prisma.matterWorkflow.findUnique({
      where: { matterId },
      select: { id: true },
    });
    if (!workflow || step.workflowId !== workflow.id) {
      return NextResponse.json({ error: "step_not_in_matter" }, { status: 404 });
    }

    return NextResponse.json({ step });
  } catch (e) {
    return handleApiError("matter-step.get", e);
  }
}

const UpdateSchema = z.object({
  status: z.enum(["pending", "in_progress", "blocked", "completed", "skipped", "failed"]).optional(),
  notesAr: z.string().max(5000).optional().nullable(),
  notesEn: z.string().max(5000).optional().nullable(),
  blockedReason: z.string().max(2000).optional().nullable(),
  assignedToUserId: z.string().optional().nullable(),
});

// Allowed status transitions live in @/lib/matter-steps — any-to-any jumps
// (pending → completed, completed → skipped, …) are rejected with 409.

/**
 * PATCH /api/matters/[id]/steps/[stepId]
 * Update a step (status, notes, blocked reason, assignee).
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; stepId: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "matter-step-patch", identity: session.id, perMinute: 30, perHour: 200 });
    if (denied) return denied;
    const { id: matterId, stepId } = await params;
    const body = await req.json();
    const parsed = UpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    const matter = await prisma.legalMatter.findUnique({
      where: { id: matterId },
      select: { id: true, clientId: true, lawyerId: true },
    });
    if (!matter) return NextResponse.json({ error: "matter_not_found" }, { status: 404 });

    const isClient = matter.clientId === session.id;
    const isLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const existing = await prisma.matterStep.findUnique({ where: { id: stepId } });
    if (!existing) return NextResponse.json({ error: "step_not_found" }, { status: 404 });

    // Verify the step belongs to this matter's workflow — prevents cross-matter
    // IDOR where a user with access to one matter could update steps in another
    // matter by guessing step IDs.
    const workflow = await prisma.matterWorkflow.findUnique({
      where: { matterId },
      select: { id: true },
    });
    if (!workflow || existing.workflowId !== workflow.id) {
      return NextResponse.json({ error: "step_not_in_matter" }, { status: 404 });
    }

    if (
      data.status !== undefined &&
      !isAllowedStepTransition(existing.status as MatterStepStatus, data.status)
    ) {
      return NextResponse.json(
        { error: "invalid_status_transition", from: existing.status, to: data.status },
        { status: 409 },
      );
    }

    const updated = await prisma.matterStep.update({
      where: { id: stepId },
      data: {
        ...(data.status !== undefined ? {
          status: data.status,
          ...(data.status === "in_progress" && !existing.startedAt ? { startedAt: new Date() } : {}),
          ...(data.status === "completed" && existing.status !== "completed" ? { completedAt: new Date() } : {}),
          // Reopening a completed step clears the completion stamp so the
          // row never reads "pending, completed at …" in the past.
          ...(data.status !== "completed" && existing.status === "completed" ? { completedAt: null } : {}),
        } : {}),
        ...(data.notesAr !== undefined ? { notesAr: data.notesAr } : {}),
        ...(data.notesEn !== undefined ? { notesEn: data.notesEn } : {}),
        ...(data.blockedReason !== undefined ? { blockedReason: data.blockedReason } : {}),
        ...(data.assignedToUserId !== undefined ? { assignedToUserId: data.assignedToUserId } : {}),
      },
    });

    await audit("matter.step_updated", "LegalMatter", matterId, {
      actorId: session.id,
      reasonCode: "step_status_changed",
      before: { stepStatus: existing.status },
      after: { stepStatus: updated.status },
    });

    return NextResponse.json({ step: updated });
  } catch (e) {
    return handleApiError("matter-step.update", e);
  }
}
