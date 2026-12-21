import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySessionStrict } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  notes: z.string().max(4000),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const denied = await enforceRateLimit(request, { bucket: "contract-review", identity: session.id, perMinute: 5, perHour: 30 });
    if (denied) return denied;

    const { id } = await params;

    const parsed = Schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "notes_too_short" },
        { status: 400 },
      );
    }
    const { notes } = parsed.data;

    if (notes.trim().length < 10) {
      return NextResponse.json(
        { error: "notes_too_short" },
        { status: 400 },
      );
    }

    // Fetch contract
    const contract = await prisma.generatedContract.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        reviewedByUserId: true,
        userId: true,
      },
    });

    if (!contract) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // Authorize: must be assigned reviewer OR admin
    const isReviewer = contract.reviewedByUserId === session.id;
    const isAdmin = session.role === "ADMIN";

    if (!isReviewer && !isAdmin) {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }

    // Must be under_review
    if (contract.status !== "under_review") {
      return NextResponse.json(
        { error: "invalid_status", current: contract.status },
        { status: 400 },
      );
    }

    // Update contract
    await prisma.generatedContract.update({
      where: { id },
      data: {
        reviewNotes: notes.trim(),
        status: "approved",
        reviewedAt: new Date(),
      },
    });

    // Notify contract owner
    if (contract.userId) {
      await notify({
        userId: contract.userId,
        kind: "lawyer_responded",
        title: "تمت مراجعة العقد / Contract review completed",
        body: notes.trim().slice(0, 120),
        link: `/dashboard/contracts/${id}`,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return handleApiError("user:contracts:review", e);
  }
}
