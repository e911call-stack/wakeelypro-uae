import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/services
 * Public catalog endpoint. Returns active services.
 *
 * Query params:
 *   - category: ServiceCategory (poa | contract_review | lease_drafting | legal_consultation | other)
 *   - practiceAreaSlug: PracticeArea.slug
 *   - jurisdictionCode: Jurisdiction.code
 *
 * Returns: { services: [...] }
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const practiceAreaSlug = searchParams.get("practiceAreaSlug");
    const jurisdictionCode = searchParams.get("jurisdictionCode");

    const where: Record<string, unknown> = { isActive: true };
    if (category) where.category = category;
    if (practiceAreaSlug) {
      where.practiceArea = { slug: practiceAreaSlug };
    }
    if (jurisdictionCode) {
      where.jurisdiction = { code: jurisdictionCode };
    }

    const services = await prisma.service.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
      select: {
        id: true,
        slug: true,
        nameAr: true,
        nameEn: true,
        descriptionAr: true,
        descriptionEn: true,
        category: true,
        deliveryMode: true,
        priceAed: true,
        estimatedHours: true,
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
      },
    });

    return NextResponse.json({ services });
  } catch (e) {
    return handleApiError("services.list", e);
  }
}
