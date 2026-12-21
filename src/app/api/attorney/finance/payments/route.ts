import { NextResponse } from "next/server";
import { requireVerifiedLawyer } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { getAttorneyPayments } from "@/lib/attorney/finance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = ["PAID", "PENDING", "REFUND_PENDING", "REFUNDED", "FAILED"] as const;
type StatusFilter = (typeof VALID_STATUSES)[number];

/**
 * GET /api/attorney/finance/payments?status=PAID&page=1&pageSize=20
 *
 * Returns a paginated list of payments for the logged-in attorney. Scoped to
 * the lawyer's own payments via `getAttorneyPayments()`.
 */
export async function GET(req: Request) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { lawyerId } = guard;

    const url = new URL(req.url);
    const rawStatus = url.searchParams.get("status");
    const status: StatusFilter | undefined =
      rawStatus && (VALID_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as StatusFilter)
        : undefined;

    const page = Math.max(parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20, 100);

    const result = await getAttorneyPayments(lawyerId, { status, page, pageSize });
    return NextResponse.json(result);
  } catch (e: unknown) {
    return handleApiError("attorney:finance:payments", e);
  }
}
