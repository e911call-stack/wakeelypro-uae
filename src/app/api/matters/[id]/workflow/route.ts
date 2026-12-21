import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { getWorkflowForMatter } from "@/lib/matter-workflow";

export const runtime = "nodejs";

/**
 * GET /api/matters/[id]/workflow
 * Returns the workflow + steps + tasks for a matter.
 * Client, assigned lawyer, or admin can access.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id: matterId } = await params;

    // Verify the matter exists + the user has access
    const matter = await prisma.legalMatter.findUnique({
      where: { id: matterId },
      select: { id: true, clientId: true, lawyerId: true },
    });
    if (!matter) return NextResponse.json({ error: "matter_not_found" }, { status: 404 });

    // Access: client, assigned lawyer, or admin
    const isClient = matter.clientId === session.id;
    const isLawyer =
      session.lawyerId && matter.lawyerId === session.lawyerId;
    const isAdmin = session.role === "ADMIN";
    if (!isClient && !isLawyer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    const workflow = await getWorkflowForMatter(matterId);
    if (!workflow) {
      return NextResponse.json({ error: "workflow_not_found" }, { status: 404 });
    }

    return NextResponse.json({ workflow });
  } catch (e) {
    return handleApiError("matter-workflow.get", e);
  }
}
