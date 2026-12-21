import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifySessionStrict } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import type { TrackResult } from "@/lib/concierge/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/concierge/track — case & consultation status lookup for the
 * legal aid concierge (the floating assistant).
 *
 * Body: { reference: string } — a matter ID (cuid, full or last 8+ chars),
 * an appointment paymentRef (PAY-YYYYMMDD-XXXXXX) or ID, or a consultation ID.
 *
 * Authorization model (matches the platform rule: 404/empty, never 403, to
 * avoid existence leaks): results are ALWAYS scoped to the caller's own
 * rows. A reference that belongs to somebody else is simply "not found".
 *
 * Responses:
 *   200 { kind: "matter"|"appointment"|"consultation", … } — found
 *   200 { kind: "not_found", reference }                   — nothing of yours matches
 *   401 { error: "auth_required" }                        — sign in first
 *   400 { error: "invalid_reference" }                   — malformed input
 *   429 rate_limited
 */

const Schema = z.object({
  reference: z
    .string()
    .trim()
    .min(6)
    .max(64)
    .regex(/^[A-Za-z0-9][A-Za-z0-9-]*$/, "alphanumeric and dashes only"),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_reference" }, { status: 400 });
    }
    const reference = parsed.data.reference.toUpperCase();

    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "auth_required" }, { status: 401 });
    }

    const denied = await enforceRateLimit(req, {
      bucket: "concierge-track",
      identity: session.id,
      perMinute: 10,
      perHour: 40,
    });
    if (denied) return denied;

    const isPayRef = reference.startsWith("PAY-");
    // Partial matches (the tail of a cuid) are allowed once they are long
    // enough not to fan out into a scan.
    const suffix = reference.length >= 8 ? reference : null;

    /* ---- 1. Legal matters (legal aid requests) ---- */
    const matter = await prisma.legalMatter.findFirst({
      where: {
        clientId: session.id,
        OR: [{ id: reference }, ...(suffix ? [{ id: { endsWith: suffix } }] : [])],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        title: true,
        updatedAt: true,
        practiceArea: { select: { nameAr: true, nameEn: true } },
        lawyer: { select: { user: { select: { name: true } } } },
      },
    });
    if (matter) {
      const result: TrackResult = {
        kind: "matter",
        id: matter.id,
        status: matter.status,
        title: matter.title,
        updatedAt: matter.updatedAt.toISOString(),
        lawyerName: matter.lawyer?.user?.name ?? undefined,
        practiceAreaName: {
          ar: matter.practiceArea?.nameAr ?? null,
          en: matter.practiceArea?.nameEn ?? null,
        },
      };
      return NextResponse.json(result);
    }

    /* ---- 2. Appointments (consultation bookings; PAY- payment refs) ---- */
    const appointment = await prisma.appointment.findFirst({
      where: {
        clientUserId: session.id,
        OR: [
          { id: reference },
          ...(suffix ? [{ id: { endsWith: suffix } }] : []),
          ...(isPayRef
            ? [
                { paymentRef: reference },
                { paymentRef: { startsWith: reference } },
                { paymentRef: { endsWith: reference.replace(/^PAY-/, "") } },
              ]
            : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        startAt: true,
        paymentRef: true,
        lawyer: { select: { user: { select: { name: true } } } },
      },
    });
    if (appointment) {
      const result: TrackResult = {
        kind: "appointment",
        id: appointment.id,
        status: appointment.status,
        startAt: appointment.startAt.toISOString(),
        lawyerName: appointment.lawyer?.user?.name ?? undefined,
        paymentRef: appointment.paymentRef ?? undefined,
      };
      return NextResponse.json(result);
    }

    /* ---- 3. Consultations (document-review consultations) ---- */
    const consultation = await prisma.consultation.findFirst({
      where: {
        userId: session.id,
        OR: [{ id: reference }, ...(suffix ? [{ id: { endsWith: suffix } }] : [])],
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        lawyerId: true,
      },
    });
    if (consultation) {
      // Consultation has no direct lawyer relation — resolve the name via
      // the profile row (single indexed lookup by primary key).
      let lawyerName: string | undefined;
      if (consultation.lawyerId) {
        const profile = await prisma.lawyerProfile.findUnique({
          where: { id: consultation.lawyerId },
          select: { user: { select: { name: true } } },
        });
        lawyerName = profile?.user?.name ?? undefined;
      }
      const result: TrackResult = {
        kind: "consultation",
        id: consultation.id,
        status: consultation.status,
        createdAt: consultation.createdAt.toISOString(),
        lawyerName,
      };
      return NextResponse.json(result);
    }

    return NextResponse.json({ kind: "not_found", reference } satisfies TrackResult);
  } catch (e) {
    return handleApiError("concierge.track", e);
  }
}
