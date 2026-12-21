import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { DIRECTORY_SELECT, DIRECTORY_ORDER_BY, buildDirectoryWhere } from "@/lib/directory";

export const runtime = "nodejs";

/**
 * Public directory list. Neutral by design: alphabetical order, filters only,
 * and no rating / fee / subscription / featured data (see src/lib/directory.ts).
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") ?? "50", 10) || 50, 1), 100);
    const list = (k: string) => searchParams.getAll(k).flatMap((v) => v.split(",")).filter(Boolean);

    const lawyers = await prisma.lawyerProfile.findMany({
      where: buildDirectoryWhere({ spec: list("spec"), city: list("city"), language: list("lang") }),
      orderBy: DIRECTORY_ORDER_BY,
      select: { ...DIRECTORY_SELECT, userId: true },
      take: limit,
    });

    return NextResponse.json({
      lawyers: lawyers.map((l) => ({
        id: l.id,
        userId: l.userId,
        name: l.user.name,
        barNumber: l.barNumber,
        specialties: l.specialties,
        cities: l.cities,
        languages: l.languages,
      })),
    });
  } catch (e: unknown) {
    return handleApiError("lawyers:list", e);
  }
}
