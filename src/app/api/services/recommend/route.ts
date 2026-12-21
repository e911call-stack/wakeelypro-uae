import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  intakeId: z.string().max(100).optional(),
  questionId: z.string().max(100).optional(),
  userFacts: z
    .object({
      practiceAreaSlug: z.string().max(100).optional(),
      jurisdictionCode: z.string().max(50).optional(),
    })
    .optional(),
});

/**
 * POST /api/services/recommend
 * Given an intake, question, or analysis context, return ranked service
 * recommendations. Deterministic — NOT LLM-generated (Decision §8: service
 * recommendations are rule-based, never LLM assumptions).
 *
 * Input: { intakeId?, questionId?, analysisId?, userFacts?: { practiceAreaSlug?, jurisdictionCode? } }
 * Output: { recommendations: [{ service, score, reasons[] }] }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "services-recommend", identity: session.id, perMinute: 20, perHour: 120 });
    if (denied) return denied;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const body = parsed.data;

    let practiceAreaSlug: string | null = null;
    let jurisdictionCode: string | null = null;

    // Resolve context from intakeId
    if (body.intakeId) {
      const intake = await prisma.legalIntake.findUnique({
        where: { id: String(body.intakeId) },
        select: {
          userId: true,
          recommendedPracticeAreaId: true,
          recommendedJurisdictionId: true,
          structured: true,
        },
      });
      // H1: only the intake's owner may derive context from it. A foreign
      // id is treated exactly like a missing one so the response never
      // reveals whether another user's intake exists.
      if (intake && intake.userId === session.id) {
        if (intake.recommendedPracticeAreaId) {
          const pa = await prisma.practiceArea.findUnique({
            where: { id: intake.recommendedPracticeAreaId },
            select: { slug: true },
          });
          if (pa) practiceAreaSlug = pa.slug;
        }
        if (intake.recommendedJurisdictionId) {
          const j = await prisma.jurisdiction.findUnique({
            where: { id: intake.recommendedJurisdictionId },
            select: { code: true },
          });
          if (j) jurisdictionCode = j.code;
        }
        // Also try to extract from structured.structured.practice_area
        if (!practiceAreaSlug && intake.structured) {
          const s = intake.structured as { practice_area?: string; jurisdiction?: { country?: string } };
          if (s.practice_area) practiceAreaSlug = s.practice_area;
        }
      }
    }

    // Resolve context from questionId
    if (body.questionId) {
      const q = await prisma.legalQuestion.findUnique({
        where: { id: String(body.questionId) },
        select: {
          userId: true,
          visibility: true,
          practiceAreaId: true,
          jurisdictionId: true,
        },
      });
      // H1: owner, or a publicly visible question (its practice area is
      // already public on /questions/[slug]). Anything else is ignored.
      if (q && (q.userId === session.id || q.visibility === "public_q")) {
        if (q.practiceAreaId) {
          const pa = await prisma.practiceArea.findUnique({
            where: { id: q.practiceAreaId },
            select: { slug: true },
          });
          if (pa) practiceAreaSlug = pa.slug;
        }
        if (q.jurisdictionId) {
          const j = await prisma.jurisdiction.findUnique({
            where: { id: q.jurisdictionId },
            select: { code: true },
          });
          if (j) jurisdictionCode = j.code;
        }
      }
    }

    // Allow direct userFacts override
    if (body.userFacts?.practiceAreaSlug) practiceAreaSlug = body.userFacts.practiceAreaSlug;
    if (body.userFacts?.jurisdictionCode) jurisdictionCode = body.userFacts.jurisdictionCode;

    // Query active services
    const services = await prisma.service.findMany({
      where: {
        isActive: true,
        deliveryMode: { not: "unknown" },
      },
      include: {
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
      },
    });

    // Score each service deterministically
    const recommendations = services
      .map((svc) => {
        const reasons: string[] = [];
        let score = 0;

        // Practice area match: +0.5
        if (practiceAreaSlug && svc.practiceArea?.slug === practiceAreaSlug) {
          score += 0.5;
          reasons.push(`practice_area_match:${practiceAreaSlug}`);
        } else if (svc.practiceArea) {
          score += 0.1;
          reasons.push(`practice_area:${svc.practiceArea.slug}`);
        }

        // Jurisdiction match: +0.2
        if (jurisdictionCode) {
          if (!svc.jurisdiction) {
            // null jurisdiction = available everywhere
            score += 0.2;
            reasons.push("jurisdiction:all");
          } else if (svc.jurisdiction.code === jurisdictionCode) {
            score += 0.2;
            reasons.push(`jurisdiction_match:${jurisdictionCode}`);
          }
        }

        // Delivery mode: fully_remote gets a boost (+0.3), hybrid (+0.1)
        if (svc.deliveryMode === "fully_remote") {
          score += 0.3;
          reasons.push("delivery:fully_remote");
        } else if (svc.deliveryMode === "hybrid") {
          score += 0.1;
          reasons.push("delivery:hybrid");
        }

        return {
          service: {
            id: svc.id,
            slug: svc.slug,
            nameAr: svc.nameAr,
            nameEn: svc.nameEn,
            descriptionAr: svc.descriptionAr,
            descriptionEn: svc.descriptionEn,
            category: svc.category,
            deliveryMode: svc.deliveryMode,
            priceAed: svc.priceAed,
            estimatedHours: svc.estimatedHours,
            practiceArea: svc.practiceArea,
            jurisdiction: svc.jurisdiction,
          },
          score,
          reasons,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5); // top 5

    return NextResponse.json({ recommendations });
  } catch (e) {
    return handleApiError("services.recommend", e);
  }
}
