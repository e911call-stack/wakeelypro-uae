import { NextResponse } from "next/server";
import { z } from "zod";
import { guardVerifiedLawyerApi } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  date: z.string().datetime(),
  reason: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(req, { bucket: "blocked-dates", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;


    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const blockedDate = await prisma.lawyerBlockedDate.create({
      data: {
        lawyerProfileId: lawyerId,
        date: new Date(parsed.data.date),
        reason: parsed.data.reason ?? null,
      },
    });

    return NextResponse.json({ ok: true, blockedDate });
  } catch (e: unknown) {
    return handleApiError("lawyer:blocked-dates:create", e);
  }
}

export async function DELETE(req: Request) {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { lawyerId } = guard;

    const body = await req.json().catch(() => ({}));
    const { id } = body;
    if (!id) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }

    const blocked = await prisma.lawyerBlockedDate.findFirst({
      where: { id, lawyerProfileId: lawyerId },
    });
    if (!blocked) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await prisma.lawyerBlockedDate.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return handleApiError("lawyer:blocked-dates:delete", e);
  }
}
