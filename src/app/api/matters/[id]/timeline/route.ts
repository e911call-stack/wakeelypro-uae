import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { getMatterTimeline } from "@/lib/user/matter-timeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/matters/[id]/timeline
 *
 * Returns the timeline of events for a matter — aggregated from workflow
 * steps, documents, messages, inquiries, appointments, and audit logs.
 *
 * Authorization: the caller must be the matter's client, the assigned
 * lawyer, or an admin. Returns 404 if the matter doesn't exist or the
 * caller lacks access (we use 404 not 403 to avoid leaking existence).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession();
    const { id: matterId } = await params;

    // Verify access — client, assigned lawyer, or admin.
    const matter = await prisma.legalMatter.findUnique({
      where: { id: matterId },
      select: { clientId: true, lawyerId: true },
    });
    if (!matter) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    const isClient = matter.clientId === session.id;
    const isAssignedLawyer = session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isAssignedLawyer && !isAdmin) {
      // 404 not 403 — don't leak existence
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    const events = await getMatterTimeline(matterId);
    return NextResponse.json({ events });
  } catch (e: unknown) {
    return handleApiError("matters:timeline", e);
  }
}
