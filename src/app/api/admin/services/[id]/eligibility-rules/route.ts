import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * GET /api/admin/services/[id]/eligibility-rules
 * List all eligibility rules for a service. ADMIN only.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;

    const rules = await prisma.serviceEligibilityRule.findMany({
      where: { serviceId: id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    return NextResponse.json({ rules });
  } catch (e) {
    return handleApiError("admin-eligibility-rules.list", e);
  }
}

// ── POST: create a new eligibility rule ──────────────────────────────────────

const CreateSchema = z.object({
  kind: z.enum(["jurisdiction", "age", "residency", "document_possession", "prior_step_done", "payment_received", "custom_rule"]),
  ruleKey: z.string().min(1).max(80),
  ruleValue: z.string().min(1).max(200),
  descriptionAr: z.string().max(2000).optional(),
  descriptionEn: z.string().max(2000).optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});

/**
 * POST /api/admin/services/[id]/eligibility-rules
 * Create a new eligibility rule. ADMIN only.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await params;
    const body = await req.json();
    const parsed = CreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    // Verify service exists
    const service = await prisma.service.findUnique({ where: { id }, select: { id: true } });
    if (!service) return NextResponse.json({ error: "service_not_found" }, { status: 404 });

    const rule = await prisma.serviceEligibilityRule.create({
      data: {
        serviceId: id,
        kind: data.kind,
        ruleKey: data.ruleKey,
        ruleValue: data.ruleValue,
        descriptionAr: data.descriptionAr ?? null,
        descriptionEn: data.descriptionEn ?? null,
        isActive: data.isActive,
        sortOrder: data.sortOrder,
      },
    });

    return NextResponse.json({ rule }, { status: 201 });
  } catch (e) {
    return handleApiError("admin-eligibility-rules.create", e);
  }
}
