import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * GET /api/admin/services/[id]
 * Get a single service with full detail (requirements + procedures + steps + citations).
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const service = await prisma.service.findUnique({
      where: { id },
      include: {
        practiceArea: true,
        jurisdiction: true,
        requirements: { orderBy: { sortOrder: "asc" } },
        procedures: {
          orderBy: { version: "desc" },
          include: {
            steps: {
              orderBy: { sortOrder: "asc" },
              include: {
                citations: { include: { corpus: true } },
              },
            },
          },
        },
        citations: { include: { corpus: true } },
      },
    });
    if (!service) return NextResponse.json({ error: "service_not_found" }, { status: 404 });
    return NextResponse.json({ service });
  } catch (e) {
    return handleApiError("admin-services.detail", e);
  }
}

// ── PATCH: update a service ─────────────────────────────────────────────────

const UpdateSchema = z.object({
  nameAr: z.string().min(3).max(100).optional(),
  nameEn: z.string().min(3).max(100).optional(),
  descriptionAr: z.string().max(5000).optional(),
  descriptionEn: z.string().max(5000).optional(),
  category: z.enum(["poa", "contract_review", "lease_drafting", "legal_consultation", "other"]).optional(),
  practiceAreaSlug: z.string().optional().nullable(),
  jurisdictionCode: z.string().optional().nullable(),
  deliveryMode: z.enum(["fully_remote", "hybrid", "in_person_required", "case_by_case", "unknown"]).optional(),
  priceAed: z.number().int().min(0).max(100000).optional(),
  estimatedHours: z.number().int().min(1).max(10000).optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

/**
 * PATCH /api/admin/services/[id]
 * Update a service. ADMIN only. Partial update — only provided fields are changed.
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

    // Resolve practiceAreaId if provided
    let practiceAreaId: string | null | undefined = undefined;
    if (data.practiceAreaSlug !== undefined) {
      if (data.practiceAreaSlug === null) {
        practiceAreaId = null;
      } else {
        const pa = await prisma.practiceArea.findUnique({
          where: { slug: data.practiceAreaSlug },
          select: { id: true },
        });
        if (!pa) return NextResponse.json({ error: "practice_area_not_found" }, { status: 400 });
        practiceAreaId = pa.id;
      }
    }

    // Resolve jurisdictionId if provided
    let jurisdictionId: string | null | undefined = undefined;
    if (data.jurisdictionCode !== undefined) {
      if (data.jurisdictionCode === null) {
        jurisdictionId = null;
      } else {
        const j = await prisma.jurisdiction.findUnique({
          where: { code: data.jurisdictionCode },
          select: { id: true },
        });
        if (!j) return NextResponse.json({ error: "jurisdiction_not_found" }, { status: 400 });
        jurisdictionId = j.id;
      }
    }

    // Verify the service exists
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: "service_not_found" }, { status: 404 });

    const updated = await prisma.service.update({
      where: { id },
      data: {
        ...(data.nameAr !== undefined ? { nameAr: data.nameAr } : {}),
        ...(data.nameEn !== undefined ? { nameEn: data.nameEn } : {}),
        ...(data.descriptionAr !== undefined ? { descriptionAr: data.descriptionAr } : {}),
        ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(practiceAreaId !== undefined ? { practiceAreaId } : {}),
        ...(jurisdictionId !== undefined ? { jurisdictionId } : {}),
        ...(data.deliveryMode !== undefined ? { deliveryMode: data.deliveryMode } : {}),
        ...(data.priceAed !== undefined ? { priceAed: data.priceAed } : {}),
        ...(data.estimatedHours !== undefined ? { estimatedHours: data.estimatedHours } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });

    return NextResponse.json({ service: updated });
  } catch (e) {
    return handleApiError("admin-services.update", e);
  }
}
