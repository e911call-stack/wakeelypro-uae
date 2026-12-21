import { NextResponse } from "next/server";
import { z } from "zod";
import { guardVerifiedLawyerApi } from "@/lib/session-server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

const UpsertSchema = z.object({
  dayOfWeek: z.number().min(0).max(6),
  startMinutes: z.number().min(0).max(1439),
  endMinutes: z.number().min(1).max(1440),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { lawyerId } = guard;

    const availability = await prisma.lawyerAvailability.findMany({
      where: { lawyerProfileId: lawyerId },
      orderBy: [{ dayOfWeek: "asc" }, { startMinutes: "asc" }],
    });

    const blockedDates = await prisma.lawyerBlockedDate.findMany({
      where: { lawyerProfileId: lawyerId },
      orderBy: { date: "asc" },
    });

    return NextResponse.json({ availability, blockedDates });
  } catch (e: unknown) {
    return handleApiError("lawyer:availability:get", e);
  }
}

export async function POST(req: Request) {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { session, lawyerId } = guard;
    const denied = await enforceRateLimit(req, { bucket: "availability-post", identity: session.id, perMinute: 20, perHour: 100 });
    if (denied) return denied;


    const body = await req.json();
    const parsed = UpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request", details: parsed.error.flatten() }, { status: 400 });
    }

    const { dayOfWeek, startMinutes, endMinutes, isActive } = parsed.data;

    if (startMinutes >= endMinutes) {
      return NextResponse.json({ error: "start_after_end" }, { status: 400 });
    }

    const slot = await prisma.lawyerAvailability.create({
      data: {
        lawyerProfileId: lawyerId,
        dayOfWeek,
        startMinutes,
        endMinutes,
        timezone: "Asia/Dubai",
        isActive: isActive ?? true,
      },
    });

    return NextResponse.json({ ok: true, slot });
  } catch (e: unknown) {
    return handleApiError("lawyer:availability:create", e);
  }
}
