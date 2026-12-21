import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * GET /api/admin/services
 * Admin list endpoint. Returns ALL services (including draft/deprecated).
 *
 * Query params:
 *   - status: filter by isActive (true | false | "all")
 *
 * Returns: { services: [...] }
 */
export async function GET(req: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get("status");

    const where: Record<string, unknown> = {};
    if (statusFilter === "true") where.isActive = true;
    else if (statusFilter === "false") where.isActive = false;

    const services = await prisma.service.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
      select: {
        id: true,
        slug: true,
        nameAr: true,
        nameEn: true,
        category: true,
        deliveryMode: true,
        priceAed: true,
        estimatedHours: true,
        isActive: true,
        sortOrder: true,
        createdAt: true,
        updatedAt: true,
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
        _count: {
          select: {
            requirements: true,
            procedures: true,
            citations: true,
          },
        },
      },
    });

    return NextResponse.json({ services });
  } catch (e) {
    return handleApiError("admin-services.list", e);
  }
}

// ── POST: create a new service ──────────────────────────────────────────────

const CreateSchema = z.object({
  slug: z.string().min(3).max(80).regex(/^[a-z0-9-]+$/, "slug must be lowercase, alphanumeric, hyphens only"),
  nameAr: z.string().min(3).max(100),
  nameEn: z.string().min(3).max(100),
  descriptionAr: z.string().max(5000).optional(),
  descriptionEn: z.string().max(5000).optional(),
  category: z.enum(["poa", "contract_review", "lease_drafting", "legal_consultation", "other"]),
  practiceAreaSlug: z.string().optional(),
  jurisdictionCode: z.string().optional(),
  deliveryMode: z.enum(["fully_remote", "hybrid", "in_person_required", "case_by_case", "unknown"]).default("unknown"),
  priceAed: z.number().int().min(0).max(100000).default(0),
  estimatedHours: z.number().int().min(1).max(10000).optional(),
  isActive: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

/**
 * POST /api/admin/services
 * Create a new service. ADMIN only.
 */
export async function POST(req: NextRequest) {
  try {
    await requireAdmin();
    const body = await req.json();
    const parsed = CreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    // Resolve practiceAreaId
    let practiceAreaId: string | null = null;
    if (data.practiceAreaSlug) {
      const pa = await prisma.practiceArea.findUnique({
        where: { slug: data.practiceAreaSlug },
        select: { id: true },
      });
      if (!pa) return NextResponse.json({ error: "practice_area_not_found" }, { status: 400 });
      practiceAreaId = pa.id;
    }

    // Resolve jurisdictionId
    let jurisdictionId: string | null = null;
    if (data.jurisdictionCode) {
      const j = await prisma.jurisdiction.findUnique({
        where: { code: data.jurisdictionCode },
        select: { id: true },
      });
      if (!j) return NextResponse.json({ error: "jurisdiction_not_found" }, { status: 400 });
      jurisdictionId = j.id;
    }

    // Check slug uniqueness
    const existing = await prisma.service.findUnique({ where: { slug: data.slug } });
    if (existing) {
      return NextResponse.json({ error: "slug_already_exists" }, { status: 409 });
    }

    const service = await prisma.service.create({
      data: {
        slug: data.slug,
        nameAr: data.nameAr,
        nameEn: data.nameEn,
        descriptionAr: data.descriptionAr ?? null,
        descriptionEn: data.descriptionEn ?? null,
        category: data.category,
        practiceAreaId,
        jurisdictionId,
        deliveryMode: data.deliveryMode,
        priceAed: data.priceAed,
        estimatedHours: data.estimatedHours ?? null,
        isActive: data.isActive,
        sortOrder: data.sortOrder,
      },
    });

    return NextResponse.json({ service }, { status: 201 });
  } catch (e) {
    return handleApiError("admin-services.create", e);
  }
}
