import { NextResponse } from "next/server";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { getAttorneyFinanceSummary } from "@/lib/attorney/finance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/attorney/finance/summary
 *
 * Returns the logged-in attorney's earnings totals, monthly breakdown, and
 * recent transactions. Scoped to the lawyer's own payments — see
 * `getAttorneyFinanceSummary()` for the security model.
 */
export async function GET() {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { lawyerId } = guard;
    const summary = await getAttorneyFinanceSummary(lawyerId);
    return NextResponse.json(summary);
  } catch (e: unknown) {
    return handleApiError("attorney:finance:summary", e);
  }
}
