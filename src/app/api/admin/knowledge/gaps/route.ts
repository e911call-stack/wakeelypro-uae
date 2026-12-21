import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/session-server";
import { getKnowledgeGaps } from "@/lib/legal/knowledge/gaps";

/** Spec §43-44: Admin views knowledge gaps */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const { searchParams } = request.nextUrl;
    const gaps = await getKnowledgeGaps({
      status: searchParams.get("status") ?? undefined,
      jurisdictionId: searchParams.get("jurisdictionId") ?? undefined,
      practiceAreaId: searchParams.get("practiceAreaId") ?? undefined,
      limit: parseInt(searchParams.get("limit") ?? "20", 10) || 20,
    });
    return NextResponse.json({ gaps });
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[admin-gaps] error:", error);
    return NextResponse.json({ error: "Failed to load gaps" }, { status: 500 });
  }
}
