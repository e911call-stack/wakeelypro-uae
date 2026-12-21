import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySessionStrict } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const VALID_STATUSES = ["draft", "under_review", "approved", "signed", "expired", "voided"] as const;

// Sprint 4 (audit H4): Zod input validation (schema derives from the const)
const StatusSchema = z.object({
  status: z.enum(VALID_STATUSES),
});

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  draft: ["under_review", "voided"],
  under_review: ["approved", "voided"],
  approved: ["signed", "voided"],
  signed: ["voided"],
  expired: ["voided"],
  voided: [],
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    const contract = await prisma.generatedContract.findUnique({
      where: { id },
      include: {
        template: { select: { nameAr: true, nameEn: true, slug: true } },
      },
    });

    if (!contract || contract.userId !== session.id) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const riskFactors = Array.isArray(contract.riskFactors) ? contract.riskFactors : [];

    return NextResponse.json({
      id: contract.id,
      contractNumber: contract.contractNumber,
      status: contract.status,
      riskLevel: contract.riskLevel,
      riskFactors,
      lawyerReviewRecommended: contract.lawyerReviewRecommended,
      generatedHtml: contract.generatedHtml,
      templateNameAr: contract.template.nameAr,
      templateNameEn: contract.template.nameEn,
      templateSlug: contract.template.slug,
      reviewedAt: contract.reviewedAt?.toISOString() ?? null,
      reviewNotes: contract.reviewNotes,
      version: contract.version,
      createdAt: contract.createdAt.toISOString(),
      updatedAt: contract.updatedAt.toISOString(),
    });
  } catch (e: unknown) {
    return handleApiError("user:contracts:get", e);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const denied = await enforceRateLimit(request, { bucket: "contract-patch", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;

    const { id } = await params;

    const parsed = StatusSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_status", allowed: VALID_STATUSES },
        { status: 400 },
      );
    }
    const { status } = parsed.data;

    // Fetch existing contract with ownership check
    const existing = await prisma.generatedContract.findUnique({
      where: { id },
      select: { userId: true, status: true },
    });

    if (!existing || existing.userId !== session.id) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Validate transition
    const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(status)) {
      return NextResponse.json(
        {
          error: "invalid_transition",
          current: existing.status,
          target: status,
          allowed,
        },
        { status: 400 },
      );
    }

    const updated = await prisma.generatedContract.update({
      where: { id },
      data: { status },
      include: {
        template: { select: { nameAr: true, nameEn: true, slug: true } },
      },
    });

    return NextResponse.json({
      id: updated.id,
      contractNumber: updated.contractNumber,
      status: updated.status,
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (e: unknown) {
    return handleApiError("user:contracts:patch", e);
  }
}
