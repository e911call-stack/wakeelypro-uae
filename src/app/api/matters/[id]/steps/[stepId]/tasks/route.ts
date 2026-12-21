import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { z } from "zod";

export const runtime = "nodejs";

const CreateSchema = z.object({
  nameAr: z.string().min(1).max(200),
  nameEn: z.string().min(1).max(200),
});

/**
 * POST /api/matters/[id]/steps/[stepId]/tasks
 * Add a task to a step.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; stepId: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "matter-task-create", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;
    const { id: matterId, stepId } = await params;
    const body = await req.json();
    const parsed = CreateSchema.safeParse(body);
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

    // Verify the step belongs to this matter's workflow — prevents cross-matter
    // IDOR where a user with access to one matter could add tasks to steps in
    // another matter by guessing step IDs.
    const step = await prisma.matterStep.findUnique({ where: { id: stepId }, select: { workflowId: true } });
    if (!step) return NextResponse.json({ error: "step_not_found" }, { status: 404 });
    const workflow = await prisma.matterWorkflow.findUnique({
      where: { matterId },
      select: { id: true },
    });
    if (!workflow || step.workflowId !== workflow.id) {
      return NextResponse.json({ error: "step_not_in_matter" }, { status: 404 });
    }

    const task = await prisma.matterTask.create({
      data: {
        stepId,
        nameAr: data.nameAr,
        nameEn: data.nameEn,
      },
    });
    return NextResponse.json({ task }, { status: 201 });
  } catch (e) {
    return handleApiError("matter-task.create", e);
  }
}
