import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { guardAdminApi, getUserPermissions } from "@/lib/session-server";
import { runCorpusImportFromText } from "@/lib/admin/corpus-import";
import { PERMISSIONS } from "@/lib/admin/permissions";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 300; // embedding batches can take minutes on large files
export const dynamic = "force-dynamic";

const Schema = z.object({
  /** Raw CSV or JSON file contents (the browser reads the selected file). */
  text: z.string().min(1).max(20_000_000),
  format: z.enum(["csv", "json"]).optional(),
  dryRun: z.boolean().optional(),
  /** Stamped on rows without a jurisdictionCode column/value (default "AE"). */
  jurisdictionCode: z
    .enum(["AE", "AE-DU", "AE-AZ", "AE-SH", "AE-AJ", "AE-FU", "AE-RK", "AE-UQ"])
    .optional(),
  /** Writes require this exact confirmation; anything else is a preview. */
  confirm: z.string().max(100).optional(),
});

/**
 * POST /api/admin/law/import
 *
 * Bulk-imports UAE law articles (LegalCorpus) from a CSV/JSON file.
 *
 * Auth: fresh ADMIN session (DB role re-read + 2FA gate via guardAdminApi)
 * plus the `legal_content:write` permission. Rate-limited per admin and
 * audit-logged on both preview and import (`corpus.import_preview` /
 * `corpus.imported`).
 *
 * Safety: without `{ "confirm": "IMPORT_CORPUS" }` the endpoint is a
 * dry-run preview — it validates every row, diffs against the DB
 * (create / update / unchanged) and writes nothing (no DB writes, no
 * embedding calls). Confirmed imports upsert by (lawName, articleNumber),
 * so re-importing the same file never creates duplicates; unchanged rows
 * are skipped without spending embedding calls.
 *
 * Columns: lawName, lawNameEn, lawType, articleNumber, title, content,
 * status, effectiveFrom, amendedBy, supersededBy, sourceUrl, and optional
 * jurisdictionCode / verified (see import-parse.ts).
 */
export async function POST(req: NextRequest) {
  try {
    const guard = await guardAdminApi();
    if (!guard.ok) return guard.response;
    const { session } = guard;

    const { permissions } = await getUserPermissions(session.id);
    if (!permissions.has(PERMISSIONS.LEGAL_CONTENT_WRITE)) {
      return NextResponse.json(
        { error: "forbidden", detail: "The legal_content:write permission is required to import law articles." },
        { status: 403 },
      );
    }

    const rl = await checkRateLimitAsync(`admin_corpus_import:${session.id}`, {
      perMinute: 3,
      perHour: 20,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "invalid_request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const confirmed = parsed.data.confirm === "IMPORT_CORPUS";
    const dryRun = parsed.data.dryRun === true || !confirmed;

    const { result, fileErrors } = await runCorpusImportFromText({
      text: parsed.data.text,
      format: parsed.data.format ?? null,
      dryRun,
      actorId: session.id,
      req,
      jurisdictionCode: parsed.data.jurisdictionCode,
    });

    if (fileErrors.length > 0) {
      return NextResponse.json(
        { error: "invalid_file", detail: fileErrors.join("; "), fileErrors },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: result.failed === 0,
      dryRun: result.dryRun,
      preview: result.dryRun
        ? {
            totalRows: result.totalRows,
            validRows: result.validRows,
            errorRows: result.errorRows,
            plannedCreate: result.plannedCreate,
            plannedUpdate: result.plannedUpdate,
            plannedSkip: result.plannedSkip,
          }
        : undefined,
      report: result.dryRun
        ? undefined
        : {
            totalRows: result.totalRows,
            validRows: result.validRows,
            errorRows: result.errorRows,
            added: result.added,
            updated: result.updated,
            skipped: result.skipped,
            failed: result.failed,
            embeddings: result.embeddings,
          },
      totalsByLaw: result.totalsByLaw,
      totalArticles: result.totalArticles,
      rows: result.rows,
    });
  } catch (e) {
    return handleApiError("admin:law-import", e);
  }
}
