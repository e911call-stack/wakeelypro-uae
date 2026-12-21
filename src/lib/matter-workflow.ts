import "server-only";
import {prisma} from "@/lib/db";
import type {ProcedureStep} from "@prisma/client";

/**
 * Instantiate a MatterWorkflow from a service's active LegalProcedure.
 * Called when a LegalMatter is created with a serviceId.
 *
 * If the service has no active procedure, the workflow is created empty
 * (status=pending, no steps) — the admin can add steps later via the
 * matter workflow API.
 *
 * Best-effort: never throws — if it fails, the matter is still created
 * without a workflow. The admin can manually create the workflow later.
 */
export async function instantiateWorkflowFromService(
  matterId: string,
  serviceId: string,
): Promise<string | null> {
  try {
    // Find the active procedure for this service (highest version, status=active)
    const procedure = await prisma.legalProcedure.findFirst({
      where: { serviceId, status: "active" },
      orderBy: { version: "desc" },
      include: {
        steps: { orderBy: { sortOrder: "asc" } },
      },
    });

    // Create the workflow (with or without a procedure template)
    const workflow = await prisma.matterWorkflow.create({
      data: {
        matterId,
        procedureId: procedure?.id ?? null,
        status: procedure ? "pending" : "pending",
      },
    });

    // If we have a procedure, instantiate the steps
    if (procedure && procedure.steps.length > 0) {
      await prisma.matterStep.createMany({
        data: procedure.steps.map((step: ProcedureStep) => ({
          workflowId: workflow.id,
          procedureStepId: step.id,
          sortOrder: step.sortOrder,
          nameAr: step.nameAr,
          nameEn: step.nameEn,
          status: "pending" as const,
        })),
      });

      // Set the current step to the first one
      const firstStep = await prisma.matterStep.findFirst({
        where: { workflowId: workflow.id },
        orderBy: { sortOrder: "asc" },
        select: { id: true },
      });
      if (firstStep) {
        await prisma.matterWorkflow.update({
          where: { id: workflow.id },
          data: { currentStepId: firstStep.id },
        });
      }
    }

    return workflow.id;
  } catch (e) {
    console.error(
      `[workflow] failed to instantiate workflow for matter ${matterId}:`,
      e instanceof Error ? e.message : String(e),
    );
    return null;
  }
}

/**
 * Get the full workflow state for a matter — workflow + steps + tasks.
 */
export async function getWorkflowForMatter(matterId: string) {
  return prisma.matterWorkflow.findUnique({
    where: { matterId },
    include: {
      procedure: {
        select: { id: true, version: true, nameAr: true, nameEn: true },
      },
      currentStep: true,
      steps: {
        orderBy: { sortOrder: "asc" },
        include: {
          tasks: { orderBy: { createdAt: "asc" } },
          procedureStep: {
            select: {
              id: true,
              requiresDocumentUpload: true,
              requiresSignature: true,
              requiresNotary: true,
              estimatedHours: true,
            },
          },
        },
      },
    },
  });
}
