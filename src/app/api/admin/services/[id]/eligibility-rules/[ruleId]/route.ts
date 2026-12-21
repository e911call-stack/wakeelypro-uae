import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { z } from "zod";

export const runtime = "nodejs";

/**
 * PATCH /api/admin/services/[id]/eligibility-rules/[ruleId]
 * Update an eligibility rule (e.g., toggle isActive, change ruleValue). ADMIN only.
 *
 * DELETE (via PATCH { isActive: false }) — soft delete by deactivating.
 * Hard delete is intentionally not exposed to prevent data loss.
 */
const UpdateSchema = z.object({
  ruleKey: z.string().min(1).max(80).optional(),
  ruleValue: z.string().min(1).max(200).optional(),
  descriptionAr: z.string().max(2000).optional().nullable(),
  descriptionEn: z.string().max(2000).optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; ruleId: string }> }) {
  try {
    await requireAdmin();
    const { id, ruleId } = await params;
    const body = await req.json();
    const parsed = UpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
    }
    const data = parsed.data;

    // Verify the rule exists + belongs to this service
    const existing = await prisma.serviceEligibilityRule.findUnique({
      where: { id: ruleId },
      select: { id: true, serviceId: true },
    });
    if (!existing || existing.serviceId !== id) {
      return NextResponse.json({ error: "rule_not_found" }, { status: 404 });
    }

    const updated = await prisma.serviceEligibilityRule.update({
      where: { id: ruleId },
      data: {
        ...(data.ruleKey !== undefined ? { ruleKey: data.ruleKey } : {}),
        ...(data.ruleValue !== undefined ? { ruleValue: data.ruleValue } : {}),
        ...(data.descriptionAr !== undefined ? { descriptionAr: data.descriptionAr } : {}),
        ...(data.descriptionEn !== undefined ? { descriptionEn: data.descriptionEn } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
      },
    });

    return NextResponse.json({ rule: updated });
  } catch (e) {
    return handleApiError("admin-eligibility-rules.update", e);
  }
}

/**
 * DELETE /api/admin/services/[id]/eligibility-rules/[ruleId]
 * Hard delete an eligibility rule. ADMIN only.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; ruleId: string }> }) {
  try {
    await requireAdmin();
    const { id, ruleId } = await params;

    // Verify the rule exists + belongs to this service
    const existing = await prisma.serviceEligibilityRule.findUnique({
      where: { id: ruleId },
      select: { id: true, serviceId: true },
    });
    if (!existing || existing.serviceId !== id) {
      return NextResponse.json({ error: "rule_not_found" }, { status: 404 });
    }

    await prisma.serviceEligibilityRule.delete({ where: { id: ruleId } });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleApiError("admin-eligibility-rules.delete", e);
  }
}
