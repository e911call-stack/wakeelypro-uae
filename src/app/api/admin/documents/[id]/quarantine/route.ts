import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";

export const runtime = "nodejs";

const Schema = z.object({
  reason: z.string().min(3).max(500),
});

/**
 * POST /api/admin/documents/[id]/quarantine
 *
 * Marks a document as FAILED (quarantined) with a documented reason.
 * The document is NOT deleted — the row stays for audit purposes, but
 * the file's storage pathname is preserved and the user can't re-analyze it
 * until an admin un-quarantines it (by reprocessing).
 *
 * Use this for: suspected polyglot files, malicious content, PII that
 * shouldn't have been uploaded, etc.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { session } = await requirePermission("documents:manage");
    const { id: docId } = await params;

    const rl = await checkRateLimitAsync(`admin_quarantine:${session.id}`, { perMinute: 10, perHour: 50 });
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

    const doc = await prisma.document.findUnique({
      where: { id: docId },
      select: { id: true, title: true, status: true, userId: true, fileUrl: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (doc.status === "FAILED") {
      return NextResponse.json(
        { error: "already_done", message: "Document is already quarantined/failed" },
        { status: 409 },
      );
    }

    // Quarantine = set status to FAILED + record the reason in metadata.
    await prisma.document.update({
      where: { id: docId },
      data: {
        status: "FAILED",
        metadata: {
          quarantined: true,
          quarantinedBy: session.id,
          quarantinedAt: new Date().toISOString(),
          reason: parsed.data.reason,
        },
      },
    });

    await audit("document.quarantined", "Document", docId, {
      actorId: session.id,
      ok: true,
      reasonCode: "admin_quarantine",
      before: { status: doc.status },
      after: { status: "FAILED", quarantined: true },
      metadata: {
        docTitle: doc.title,
        userId: doc.userId,
        reason: parsed.data.reason,
      },
    });

    return NextResponse.json({
      ok: true,
      message: `Document "${doc.title}" quarantined. The owner can't re-analyze it until un-quarantined.`,
    });
  } catch (e) {
    return handleApiError("admin:doc-quarantine", e);
  }
}
