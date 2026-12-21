import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/services/[slug]
 * Public service detail endpoint. Returns the service + requirements + active
 * procedure + steps + citations.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const service = await prisma.service.findUnique({
      where: { slug },
      include: {
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
        requirements: { orderBy: { sortOrder: "asc" } },
        citations: {
          include: {
            corpus: { select: { id: true, lawName: true, lawNameEn: true, articleNumber: true, title: true, status: true, sourceUrl: true } },
          },
        },
        procedures: {
          where: { status: "active" },
          orderBy: { version: "desc" },
          take: 1, // only the latest active version
          include: {
            steps: {
              orderBy: { sortOrder: "asc" },
              include: {
                citations: {
                  include: {
                    corpus: { select: { id: true, lawName: true, lawNameEn: true, articleNumber: true, title: true, status: true, sourceUrl: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!service) {
      return NextResponse.json({ error: "service_not_found" }, { status: 404 });
    }

    if (!service.isActive) {
      return NextResponse.json({ error: "service_not_active" }, { status: 404 });
    }

    return NextResponse.json({ service });
  } catch (e) {
    return handleApiError("services.detail", e);
  }
}
