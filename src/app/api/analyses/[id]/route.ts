import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/session-server";
import { getAnalysisById } from "@/lib/data";
import { canAccessAnalysis } from "@/lib/analysis-access";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * Authorization: ADMIN | owner | the assigned lawyer on a consultation linked
 * to this analysis (see src/lib/analysis-access-rules.ts — the single rule
 * shared with the /analyses/[id] page). Previously the check allowed ANY
 * LAWYER to read any analysis by ID — a horizontal privilege escalation that
 * exposed other users' rental contracts, employment docs, and personal data.
 */

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const user = await getServerSession();
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Direct Prisma read. The PostgREST fallback is gone — Neon Postgres is
    // reachable from Vercel serverless over the pooled TCP connection.
    const a = await getAnalysisById(id);
    if (!a) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const allowed = await canAccessAnalysis(user.id, user.role, { ...a, id });
    if (!allowed) {
      // 404 (not 403) — avoid confirming existence to non-owners.
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ analysis: a });
  } catch (e: unknown) {
    return handleApiError("analyses:get", e);
  }
}
