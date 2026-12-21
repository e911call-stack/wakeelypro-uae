import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { changeCorpusStatus, CORPUS_STATUSES } from "@/lib/admin/legal-corpus";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import type { LegalCorpusStatus } from "@prisma/client";

export const runtime = "nodejs";

const Schema = z.object({
  status: z.enum(CORPUS_STATUSES as [string, ...string[]]),
  reason: z.string().max(500).optional(),
});

/**
 * POST /api/admin/law/[id]/status
 *
 * Changes a LegalCorpus article's status:
 *   - amended: sets status=amended, stores amendedBy from reason
 *   - repealed: sets status=repealed, sets effectiveTo=now
 *   - superseded: sets status=superseded, stores supersededBy from reason
 *   - in_force: re-activates a previously amended/repealed/superseded article
 *
 * Legal history is preserved — we never delete articles, only change their
 * status. The audit log records before/after so the timeline is traceable.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("legal_content:write");
    const { id } = await params;

    const rl = await checkRateLimitAsync(`admin_corpus_status:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    const newStatus = parsed.data.status as LegalCorpusStatus;

    const existing = await prisma.legalCorpus.findUnique({
      where: { id },
      select: { id: true, lawName: true, status: true, amendedBy: true, supersededBy: true, effectiveTo: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (existing.status === newStatus) {
      return NextResponse.json({ error: "already_done", message: `Already ${newStatus}` }, { status: 409 });
    }

    const metadata: { amendedBy?: string; supersededBy?: string } = {};
    if (newStatus === "amended" && parsed.data.reason) {
      metadata.amendedBy = parsed.data.reason;
    }
    if (newStatus === "superseded" && parsed.data.reason) {
      metadata.supersededBy = parsed.data.reason;
    }

    await changeCorpusStatus(id, newStatus, metadata);

    await audit("corpus.status_changed", "LegalCorpus", id, {
      actorId: session.id,
      ok: true,
      reasonCode: `corpus_${newStatus}`,
      before: { status: existing.status },
      after: { status: newStatus, reason: parsed.data.reason },
      metadata: { lawName: existing.lawName },
    });

    return NextResponse.json({
      ok: true,
      message: `Article "${existing.lawName}" marked as ${newStatus}.`,
    });
  } catch (e) {
    return handleApiError("admin:law-status", e);
  }
}
