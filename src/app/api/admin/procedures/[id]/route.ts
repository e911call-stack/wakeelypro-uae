import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * GET /api/admin/procedures/[id]
 * Get a single procedure with steps + citations. ADMIN only.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const procedure = await prisma.legalProcedure.findUnique({
      where: { id },
      include: {
        service: { select: { id: true, slug: true, nameAr: true, nameEn: true } },
        steps: {
          orderBy: { sortOrder: "asc" },
          include: {
            citations: { include: { corpus: true } },
          },
        },
        previousVersion: { select: { id: true, version: true } },
        nextVersion: { select: { id: true, version: true } },
      },
    });
    if (!procedure) return NextResponse.json({ error: "procedure_not_found" }, { status: 404 });
    return NextResponse.json({ procedure });
  } catch (e) {
    return handleApiError("admin-procedures.detail", e);
  }
}

// ── PATCH: update procedure metadata + steps ────────────────────────────────

const StepSchema = z.object({
  id: z.string().optional(), // present = update existing; absent = create new
  sortOrder: z.number().int().min(0),
  nameAr: z.string().min(1).max(200),
  nameEn: z.string().min(1).max(200),
  descriptionAr: z.string().max(2000).optional().nullable(),
  descriptionEn: z.string().max(2000).optional().nullable(),
  requiresDocumentUpload: z.boolean().default(false),
  requiresSignature: z.boolean().default(false),
  requiresNotary: z.boolean().default(false),
  requiresExternalSystem: z.boolean().default(false),
  externalSystem: z.string().max(100).optional().nullable(),
  estimatedHours: z.number().int().min(1).max(10000).optional().nullable(),
});

const UpdateSchema = z.object({
  nameAr: z.string().min(1).max(200).optional(),
  nameEn: z.string().min(1).max(200).optional(),
  descriptionAr: z.string().max(5000).optional().nullable(),
  descriptionEn: z.string().max(5000).optional().nullable(),
  status: z.enum(["draft", "active", "superseded", "archived"]).optional(),
  steps: z.array(StepSchema).optional(), // if provided, replaces all steps
});

/**
 * PATCH /api/admin/procedures/[id]
 * Update procedure metadata. If `steps` is provided, replaces all steps
 * (deletes existing + creates new — use with care). ADMIN only.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const parsed = UpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    const existing = await prisma.legalProcedure.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "procedure_not_found" }, { status: 404 });

    // Update procedure metadata
    await prisma.legalProcedure.update({
      where: { id },
      data: {
        ...(data.nameAr !== undefined ? { nameAr: data.nameAr } : {}),
        ...(data.nameEn !== undefined ? { nameEn: data.nameEn } : {}),
        ...(data.descriptionAr !== undefined ? { descriptionAr: data.descriptionAr } : {}),
        ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });

    // If steps provided, replace them (delete all + create new)
    if (data.steps !== undefined) {
      await prisma.procedureStep.deleteMany({ where: { procedureId: id } });
      for (const step of data.steps) {
        await prisma.procedureStep.create({
          data: {
            procedureId: id,
            sortOrder: step.sortOrder,
            nameAr: step.nameAr,
            nameEn: step.nameEn,
            descriptionAr: step.descriptionAr ?? null,
            descriptionEn: step.descriptionEn ?? null,
            requiresDocumentUpload: step.requiresDocumentUpload,
            requiresSignature: step.requiresSignature,
            requiresNotary: step.requiresNotary,
            requiresExternalSystem: step.requiresExternalSystem,
            externalSystem: step.externalSystem ?? null,
            estimatedHours: step.estimatedHours ?? null,
          },
        });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError("admin-procedures.update", e);
  }
}
