import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { recalculateLawyerReputation } from "@/lib/legal/matching";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  lawyerId: z.string().min(1).max(100),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(2000).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const lawyerId = url.searchParams.get("lawyerId");
    if (!lawyerId) return NextResponse.json({ error: "lawyerId_required" }, { status: 400 });

    const reviews = await prisma.review.findMany({
      where: { lawyerId },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { name: true } } },
    });
    return NextResponse.json({ reviews });
  } catch (e) {
    return handleApiError("reviews.list", e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    if (session.role === "LAWYER") return NextResponse.json({ error: "lawyers_cannot_review" }, { status: 403 });
    // Sprint 5: async limiter (shared across instances); in_memory on backend outage.
    const rl = await checkRateLimitAsync(`reviews:${session.id}`, { perMinute: 3, perHour: 20 }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });
    }

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "rating_required" }, { status: 400 });
    const { lawyerId, rating, comment: parsedComment } = parsed.data;
    const comment = parsedComment ?? null;

    if (!lawyerId) return NextResponse.json({ error: "lawyerId_required" }, { status: 400 });
    if (!rating || rating < 1) return NextResponse.json({ error: "rating_required" }, { status: 400 });

    const lawyer = await prisma.lawyerProfile.findUnique({ where: { id: lawyerId }, select: { id: true } });
    if (!lawyer) return NextResponse.json({ error: "lawyer_not_found" }, { status: 404 });

    // Require an appointment: a user must have actually booked + completed an
    // appointment with this lawyer before reviewing. Previously a user could
    // leave reviews for any lawyer without ever booking — enables review bombing.
    const completedAppointment = await prisma.appointment.findFirst({
      where: {
        clientUserId: session.id,
        lawyerProfileId: lawyerId,
        status: "COMPLETED",
      },
      select: { id: true },
    });
    if (!completedAppointment) {
      return NextResponse.json({ error: "no_completed_appointment" }, { status: 403 });
    }

    // Wrap the review upsert + aggregate update in a transaction so two
    // concurrent reviews on the same lawyer can't both read the old aggregate
    // and lose one vote (last-write-wins race).
    const review = await prisma.$transaction(async (tx) => {
      const r = await tx.review.upsert({
        where: { userId_lawyerId: { userId: session.id, lawyerId } },
        update: { rating, comment },
        create: { userId: session.id, lawyerId, rating, comment },
      });

      const agg = await tx.review.aggregate({
        where: { lawyerId },
        _avg: { rating: true },
        _count: { rating: true },
      });
      await tx.lawyerProfile.update({
        where: { id: lawyerId },
        data: {
          rating: Math.round((agg._avg.rating ?? 0) * 10) / 10,
          totalReviews: agg._count.rating ?? 0,
        },
      });

      return r;
    });

    void recalculateLawyerReputation(lawyerId);

    return NextResponse.json({ review: { id: review.id } }, { status: 201 });
  } catch (e) {
    return handleApiError("reviews.create", e);
  }
}
