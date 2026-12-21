import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/session-server";
import { exportAuditLogsCsv } from "@/lib/admin/audit-security";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/admin/audit/export?search=&action=ALL&entity=ALL&startDate=&endDate=
 *
 * Exports filtered audit logs as a CSV download. Same filter params as the
 * audit list page, so the "Export CSV" button can just pass through the
 * current URL's query string.
 *
 * Requires the audit:read permission.
 *
 * Returns up to 10,000 rows (see exportAuditLogsCsv). For larger exports,
 * the admin should narrow the date range — a single CSV with 10k rows is
 * already pushing Excel's practical limits.
 */
export async function GET(req: NextRequest) {
  try {
    await requirePermission("audit:read");

    const url = new URL(req.url);
    const search = url.searchParams.get("search") ?? undefined;
    const action = url.searchParams.get("action") ?? "ALL";
    const entity = url.searchParams.get("entity") ?? "ALL";
    const startDate = url.searchParams.get("startDate") ?? undefined;
    const endDate = url.searchParams.get("endDate") ?? undefined;

    const csv = await exportAuditLogsCsv({
      search: search || undefined,
      action,
      entity,
      startDate,
      endDate,
    });

    // Filename includes the date range so multiple exports don't collide.
    const today = new Date().toISOString().slice(0, 10);
    const rangeLabel = startDate && endDate
      ? `${startDate.slice(0, 10)}_to_${endDate.slice(0, 10)}`
      : `all_${today}`;
    const filename = `audit_log_${rangeLabel}.csv`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (e: unknown) {
    return handleApiError("admin:audit-export", e);
  }
}
