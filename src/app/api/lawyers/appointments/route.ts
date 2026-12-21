import { NextResponse } from "next/server";
import { guardVerifiedLawyerApi } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";

export const runtime = "nodejs";

export async function GET() {
  try {
    const guard = await guardVerifiedLawyerApi();
    if (!guard.ok) return guard.response;
    const { lawyerId } = guard;

    const now = new Date();

    const appointments = await prisma.appointment.findMany({
      where: { lawyerProfileId: lawyerId },
      orderBy: { startAt: "desc" },
      include: {
        payment: { select: { status: true } },
      },
    });

    const upcoming = appointments.filter(
      (a) => a.startAt >= now && a.status !== "CANCELLED" && a.status !== "COMPLETED" && a.status !== "NO_SHOW"
    );
    const past = appointments.filter(
      (a) => a.startAt < now || a.status === "COMPLETED" || a.status === "CANCELLED" || a.status === "NO_SHOW"
    );

    return NextResponse.json({
      lawyerId: lawyerId,
      upcoming: upcoming.map(serialize),
      past: past.map(serialize),
    });
  } catch (e: unknown) {
    return handleApiError("lawyer:appointments", e);
  }
}

function serialize(a: any) {
  return {
    ...a,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt.toISOString(),
    createdAt: a.createdAt.toISOString(),
    completedAt: a.completedAt?.toISOString() ?? null,
  };
}
