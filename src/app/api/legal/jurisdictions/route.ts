import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET() {
  try {
    const jurisdictions = await prisma.jurisdiction.findMany({
      where: { isActive: true },
      orderBy: [{ country: "asc" }, { nameAr: "asc" }],
      select: { id: true, code: true, nameAr: true, nameEn: true, country: true, region: true, city: true, parentId: true },
    });
    return NextResponse.json({ jurisdictions });
  } catch (e) {
    return handleApiError("legal-jurisdictions.list", e);
  }
}
