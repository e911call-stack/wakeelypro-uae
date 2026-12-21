import {NextRequest, NextResponse} from "next/server";
import {z} from "zod";
import {prisma} from "@/lib/db";
import { requireVerifiedLawyer } from "@/lib/session-server";
import {audit} from "@/lib/audit";
import {handleApiError} from "@/lib/api-error";

export const runtime = "nodejs";

const Schema = z.object({
  dayOfWeek: z.number().min(0).max(6),
  startMinutes: z.number().min(0).max(1440),
  endMinutes: z.number().min(0).max(1440),
});

export async function POST(req: NextRequest) {
  try {
    const guard = await requireVerifiedLawyer();
    if (guard instanceof NextResponse) return guard;
    const { session, lawyerId } = guard;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    if (parsed.data.endMinutes <= parsed.data.startMinutes) return NextResponse.json({ error: "invalid_time_range" }, { status: 400 });

    const slot = await prisma.lawyerAvailability.create({
      data: { lawyerProfileId: lawyerId, dayOfWeek: parsed.data.dayOfWeek, startMinutes: parsed.data.startMinutes, endMinutes: parsed.data.endMinutes, timezone: "Asia/Dubai", isActive: true },
    });

    await audit("availability.added", "LawyerAvailability", slot.id, {
      actorId: session.id, ok: true, reasonCode: "attorney_availability",
      after: { dayOfWeek: parsed.data.dayOfWeek, startMinutes: parsed.data.startMinutes, endMinutes: parsed.data.endMinutes },
    });

    return NextResponse.json({ ok: true, message: "Availability slot added." });
  } catch (e) { return handleApiError("attorney:availability", e); }
}
