import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "@/lib/session-server";
import { getSignedDownloadUrl } from "@/lib/storage";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/documents/[id]/download
 *
 * Issues a short-lived signed Vercel Blob URL for the document's stored
 * file and 302-redirects the browser to it. The signed URL is unauthenticated
 * once issued — authorization happens HERE, before the redirect.
 *
 * Authorization: ADMIN | owner | the assigned lawyer on a matter linked to
 * this document via an Analysis.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const doc = await prisma.document.findUnique({
      where: { id },
      select: { id: true, userId: true, fileUrl: true, title: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Authorization: ADMIN, owner, or assigned lawyer.
    let allowed = session.role === "ADMIN" || doc.userId === session.id;
    if (!allowed && session.role === "LAWYER") {
      // Check if this document is linked to an analysis tied to a consultation
      // assigned to the requesting lawyer.
      const profile = await prisma.lawyerProfile.findUnique({
        where: { userId: session.id },
        select: { id: true },
      });
      if (profile) {
        const linked = await prisma.consultation.findFirst({
          where: {
            lawyerId: profile.id,
            analysis: { documentId: doc.id },
          },
          select: { id: true },
        });
        allowed = !!linked;
      }
    }
    if (!allowed) {
      // 404 (not 403) — a 403 would confirm the document exists to
      // non-owners (enumeration leak). 404 reveals nothing.
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // The Document.fileUrl column stores the Vercel Blob pathname. If empty,
    // the document row exists but no file was uploaded (text-only analysis).
    if (!doc.fileUrl) {
      return NextResponse.json({ error: "no_file" }, { status: 404 });
    }

    const signedUrl = await getSignedDownloadUrl(doc.fileUrl);
    if (!signedUrl) {
      return NextResponse.json({ error: "storage_unavailable" }, { status: 502 });
    }

    // 302 redirect — browser follows the signed URL directly.
    // The signed URL expires in ~60s, enough for the browser to fetch.
    return NextResponse.redirect(signedUrl, { status: 302 });
  } catch (e: unknown) {
    return handleApiError("documents:download", e);
  }
}
