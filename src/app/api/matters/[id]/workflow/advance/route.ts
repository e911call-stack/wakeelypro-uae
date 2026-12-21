import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation — step notes are newly bounded.
const Schema = z.object({
  notesAr: z.string().max(2000).optional(),
  notesEn: z.string().max(2000).optional(),
});

/**
 * POST /api/matters/[id]/workflow/advance
 * Advance the matter workflow to the next step.
 * - Marks the current step as completed
 * - Sets the next pending step as in_progress + currentStepId
 * - If no more steps, marks the workflow as completed + the matter as resolved
 *
 * Input: { notesAr?, notesEn? }
 *
 * Access: client, assigned lawyer, or admin.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "matter-advance", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const { id: matterId } = await params;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    const body: z.infer<typeof Schema> = parsed.success ? parsed.data : {};

    // Verify access
    const matter = await prisma.legalMatter.findUnique({
      where: { id: matterId },
      select: { id: true, clientId: true, lawyerId: true, title: true },
    });
    if (!matter) return NextResponse.json({ error: "matter_not_found" }, { status: 404 });

    const isClient = matter.clientId === session.id;
    const isLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const workflow = await prisma.matterWorkflow.findUnique({
      where: { matterId },
      include: {
        steps: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!workflow) return NextResponse.json({ error: "workflow_not_found" }, { status: 404 });
    if (workflow.status === "completed") {
      return NextResponse.json({ error: "workflow_already_completed" }, { status: 400 });
    }

    // Find the current step (or the first pending step if no current)
    const currentStep = workflow.steps.find((s) => s.id === workflow.currentStepId)
      ?? workflow.steps.find((s) => s.status === "pending" || s.status === "in_progress");

    if (!currentStep) {
      // No steps at all — mark workflow complete
      await prisma.matterWorkflow.update({
        where: { id: workflow.id },
        data: { status: "completed", completedAt: new Date(), currentStepId: null },
      });
      await prisma.legalMatter.update({
        where: { id: matterId },
        data: { status: "resolved" },
      });
      return NextResponse.json({ ok: true, workflowStatus: "completed" });
    }

    // Mark the current step as completed
    await prisma.matterStep.update({
      where: { id: currentStep.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        ...(body.notesAr ? { notesAr: body.notesAr } : {}),
        ...(body.notesEn ? { notesEn: body.notesEn } : {}),
      },
    });

    // Find the next step (the first pending step after the current one)
    const nextStep = workflow.steps.find(
      (s) => s.sortOrder > currentStep.sortOrder && s.status === "pending",
    );

    if (!nextStep) {
      // No more steps — workflow complete
      await prisma.matterWorkflow.update({
        where: { id: workflow.id },
        data: {
          status: "completed",
          completedAt: new Date(),
          currentStepId: null,
        },
      });
      await prisma.legalMatter.update({
        where: { id: matterId },
        data: { status: "resolved" },
      });

      // Notify the client
      await notify({
        userId: matter.clientId,
        kind: "ai_analysis_completed", // closest existing kind — reuse for "matter completed"
        title: "اكتملت قضيتك",
        body: `تم إكمال جميع خطوات قضية "${matter.title}".`,
        link: `/matters/${matterId}`,
        metadata: { matterId, workflowId: workflow.id },
      });

      await audit("matter.workflow_completed", "LegalMatter", matterId, {
        actorId: session.id,
        reasonCode: isLawyer ? "lawyer_completed_workflow" : isAdmin ? "admin_completed_workflow" : "client_completed_workflow",
        before: { stepStatus: currentStep.status, workflowStatus: workflow.status },
        after: { stepStatus: "completed", workflowStatus: "completed" },
      });

      return NextResponse.json({ ok: true, workflowStatus: "completed" });
    }

    // Advance to the next step
    await prisma.matterStep.update({
      where: { id: nextStep.id },
      data: {
        status: "in_progress",
        startedAt: new Date(),
      },
    });
    await prisma.matterWorkflow.update({
      where: { id: workflow.id },
      data: {
        currentStepId: nextStep.id,
        status: "in_progress",
      },
    });
    // Also update matter status to active if it was new_matter
    if (matter) {
      const currentMatter = await prisma.legalMatter.findUnique({
        where: { id: matterId },
        select: { status: true },
      });
      if (currentMatter?.status === "new_matter") {
        await prisma.legalMatter.update({
          where: { id: matterId },
          data: { status: "active" },
        });
      }
    }

    await audit("matter.step_advanced", "LegalMatter", matterId, {
      actorId: session.id,
      reasonCode: "step_completed",
      before: { stepId: currentStep.id, stepStatus: currentStep.status },
      after: { stepId: nextStep.id, stepStatus: "in_progress" },
    });

    return NextResponse.json({
      ok: true,
      workflowStatus: "in_progress",
      currentStepId: nextStep.id,
    });
  } catch (e) {
    return handleApiError("matter-workflow.advance", e);
  }
}
