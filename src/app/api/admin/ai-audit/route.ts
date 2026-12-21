import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    // C4 follow-up (Sprint 2): fresh DB role check — the JWT role claim
    // can be up to 7 days stale after a downgrade/suspend.
    await requireAdmin();
    const url = new URL(req.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50)));
    const cursor = url.searchParams.get("cursor");

    const logs = await prisma.aIAnalysisLog.findMany({
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { user: { select: { name: true } } },
    });

    const nextCursor = logs.length > limit ? logs[limit - 1]?.id : null;
    return NextResponse.json({ logs: logs.slice(0, limit), nextCursor });
  } catch (e) {
    return handleApiError("admin-ai-audit.list", e);
  }
}
