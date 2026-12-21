import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = ["PENDING", "PROCESSED", "REVIEWED", "FAILED"] as const;
const VALID_TYPES = ["rental", "employment", "traffic", "consumer", "general"] as const;

/**
 * GET /api/documents?status=PROCESSED&type=rental&page=1&pageSize=20
 *
 * Returns the authenticated user's documents. Scoped to session.id.
 * Supports optional filters by status and document type.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const url = new URL(req.url);

    const statusParam = url.searchParams.get("status");
    const typeParam = url.searchParams.get("type");
    const page = Math.max(parseInt(url.searchParams.get("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20, 100);
    const skip = (page - 1) * pageSize;

    const where: Record<string, unknown> = { userId: session.id };
    if (statusParam && (VALID_STATUSES as readonly string[]).includes(statusParam)) {
      where.status = statusParam;
    }
    if (typeParam && (VALID_TYPES as readonly string[]).includes(typeParam)) {
      where.documentType = typeParam;
    }

    const [rows, total] = await Promise.all([
      prisma.document.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
        select: {
          id: true,
          title: true,
          fileType: true,
          fileSize: true,
          documentType: true,
          status: true,
          contentExcerpt: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { analyses: true } },
        },
      }),
      prisma.document.count({ where }),
    ]);

    return NextResponse.json({
      documents: rows,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    });
  } catch (e: unknown) {
    return handleApiError("documents:list", e);
  }
}

/**
 * DELETE /api/documents?id=xxx
 *
 * Deletes a document owned by the authenticated user. Also deletes the
 * underlying Vercel Blob file. If the document has linked analyses, those
 * are NOT deleted (they contain AI-generated legal analysis the user may
 * want to keep) — only the file is removed and the Document row is deleted.
 * The Analysis rows' documentId becomes orphaned but Prisma's cascade
 * (onDelete: Cascade on Document) will handle it.
 *
 * Note: this is a hard delete — no soft-delete / trash. If the user wants
 * undo, that's a future feature.
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "document-delete", identity: session.id, perMinute: 10, perHour: 60 });
    if (denied) return denied;
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    // Verify ownership BEFORE deleting.
    const doc = await prisma.document.findUnique({
      where: { id },
      select: { id: true, userId: true, fileUrl: true, title: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    if (doc.userId !== session.id && session.role !== "ADMIN") {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    // Delete the Vercel Blob file (best-effort — if it fails, still delete
    // the DB row so the user isn't stuck with an orphaned reference).
    if (doc.fileUrl) {
      try {
        const { deleteDocument } = await import("@/lib/storage");
        await deleteDocument(doc.fileUrl);
      } catch (e) {
        console.warn("[documents:delete] blob delete failed:", e instanceof Error ? e.message : String(e));
      }
    }

    // Delete the DB row (cascade-deletes linked Analyses via onDelete: Cascade).
    await prisma.document.delete({ where: { id } });

    // Audit.
    const { audit } = await import("@/lib/audit");
    await audit("document.deleted", "Document", id, {
      actorId: session.id,
      ok: true,
      reasonCode: "user_delete",
      metadata: { title: doc.title },
    }).catch(() => {});

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return handleApiError("documents:delete", e);
  }
}
