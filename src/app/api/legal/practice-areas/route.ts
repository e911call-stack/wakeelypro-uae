import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET() {
  try {
    const practiceAreas = await prisma.practiceArea.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { nameAr: "asc" }],
      select: { id: true, slug: true, nameAr: true, nameEn: true, descriptionAr: true, descriptionEn: true, parentId: true },
    });
    return NextResponse.json({ practiceAreas });
  } catch (e) {
    return handleApiError("legal-practice-areas.list", e);
  }
}
