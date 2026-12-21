import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireFreshRole } from "@/lib/session-server";
import { getSignedDownloadUrl } from "@/lib/storage";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

/**
 * GET /api/matters/[id]/documents/[docId]/download
 *
 * Issues a short-lived signed Vercel Blob URL for a MatterDocument and
 * 302-redirects the browser. Authorization happens here, before the redirect.
 *
 * Authorization: ADMIN | the matter's owning client | the lawyer assigned
 * to the matter.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; docId: string }> },
) {
  try {
    const { id: matterId, docId } = await params;
    const { session, liveRole } = await requireFreshRole();

    const doc = await prisma.matterDocument.findUnique({
      where: { id: docId },
      include: {
        matter: {
          select: { id: true, clientId: true, lawyerId: true },
        },
      },
    });
    if (!doc || doc.matter.id !== matterId) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Authorization: ADMIN, the matter's owning client, or the assigned lawyer.
    let allowed = liveRole === "ADMIN";
    if (!allowed && liveRole === "CITIZEN") {
      allowed = doc.matter.clientId === session.id;
    }
    if (!allowed && liveRole === "LAWYER") {
      const profile = await prisma.lawyerProfile.findUnique({
        where: { userId: session.id },
        select: { id: true, verified: true },
      });
      allowed = !!profile && profile.verified && doc.matter.lawyerId === profile.id;
    }
    if (!allowed) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    if (!doc.fileUrl) {
      return NextResponse.json({ error: "no_file" }, { status: 404 });
    }

    const signedUrl = await getSignedDownloadUrl(doc.fileUrl);
    if (!signedUrl) {
      return NextResponse.json({ error: "storage_unavailable" }, { status: 502 });
    }

    return NextResponse.redirect(signedUrl, { status: 302 });
  } catch (e: unknown) {
    return handleApiError("matter-documents:download", e);
  }
}
