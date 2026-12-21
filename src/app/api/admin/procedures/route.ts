import {NextResponse} from "next/server";
import {prisma} from "@/lib/db";
import {requireAdmin} from "@/lib/session-server";
import {handleApiError} from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/admin/procedures
 * List all procedures with their service + step count. ADMIN only.
 */
export async function GET() {
  try {
    await requireAdmin();
    const procedures = await prisma.legalProcedure.findMany({
      orderBy: [{ service: { slug: "asc" } }, { version: "desc" }],
      include: {
        service: { select: { id: true, slug: true, nameAr: true, nameEn: true } },
        _count: { select: { steps: true } },
      },
    });
    return NextResponse.json({ procedures });
  } catch (e) {
    return handleApiError("admin-procedures.list", e);
  }
}
