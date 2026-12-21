import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireLawyer } from "@/lib/session-server";
import { audit } from "@/lib/audit";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { findPromotionalPhrases } from "@/lib/directory";

export const runtime = "nodejs";

const Schema = z.object({
  specialties: z.array(z.string()).optional(),
  cities: z.array(z.string()).optional(),
  hourlyRate: z.number().min(0).optional(),
  yearsExperience: z.number().min(0).optional(),
  bio: z.object({ ar: z.string(), en: z.string() }).optional(),
  isAvailable: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const { session, lawyerId } = await requireLawyer();
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

    // Directory compliance: profile text must not contain promotional / success /
    // guarantee / free-consultation language.
    const promo = findPromotionalPhrases({ bio: parsed.data.bio });
    if (promo.length > 0) {
      return NextResponse.json({ error: "promotional_content", violations: promo }, { status: 400 });
    }

    const rl = await checkRateLimitAsync(`attorney_profile:${session.id}`, { perMinute: 10, perHour: 50 });
    if (!rl.allowed) return NextResponse.json({ error: "rate_limited", retryAfter: rl.retryAfter }, { status: 429 });

    await prisma.lawyerProfile.update({ where: { id: lawyerId }, data: parsed.data });

    await audit("profile.updated", "LawyerProfile", lawyerId, {
      actorId: session.id, ok: true, reasonCode: "attorney_profile_update",
      after: parsed.data,
    });

    return NextResponse.json({ ok: true, message: "Profile updated." });
  } catch (e) { return handleApiError("attorney:profile", e); }
}
