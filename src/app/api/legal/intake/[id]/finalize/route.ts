import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { generateFinalAnalysis, auditIntakeEvent, type StructuredIntake } from "@/lib/legal/intake";
import type { findMatchingLawyers } from "@/lib/legal/matching";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  createQuestion: z.boolean().optional(),
  visibility: z.enum(["public_q", "private_q", "ai_only"]).default("ai_only"),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id: intakeId } = await params;

    // F7: finalize triggers TWO paid AI calls (generateFinalAnalysis +
    // lawyer matching) — it is the most expensive per-click endpoint in the
    // app. Per-user (5/hour, 2/min) + per-IP limits, fail-closed.
    const denied = await enforceRateLimit(req, {
      bucket: "intake-finalize",
      identity: session.id,
      perMinute: 2,
      perHour: 5,
    });
    if (denied) return denied;

    // F7: spend-cap kill switch. The flag is fail-open when absent (see
    // isFeatureEnabled) — create the "ai_intake" flag in the admin panel to
    // gain an instant AI spend circuit-breaker (see OPS_CHECKLIST.md).
    if (!(await isFeatureEnabled("ai_intake"))) {
      return NextResponse.json(
        { error: "ai_disabled", message: "التحليل الذكي معطّل مؤقتاً." },
        { status: 503 },
      );
    }

    const intake = await prisma.legalIntake.findUnique({
      where: { id: intakeId },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!intake) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (intake.userId !== session.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    if (intake.status !== "in_progress") return NextResponse.json({ error: "intake_closed" }, { status: 400 });

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const { createQuestion, visibility } = parsed.data;

    const structured = (intake.structured as unknown as StructuredIntake) ?? null;
    if (!structured) return NextResponse.json({ error: "no_structured_data" }, { status: 400 });

    const analysis = await generateFinalAnalysis(structured, intake.language, session.id, intakeId);

    // Compliance: the AI/platform never recommends, names or ranks a lawyer.
    // The user is pointed to the neutral directory instead (see UI CTA).
    const matches: Awaited<ReturnType<typeof findMatchingLawyers>> = [];
    const recommendedLawyers: Array<{ lawyerId: string; score: number; reasons: string[] }> = [];

    // ── Decision C-8: resolve AI-retrieved sources to LegalCorpus.id FKs ──────
    // Best-effort: unresolvable citations are silently skipped. The free-text
    // version stays in the AIAnalysisLog.response field for display.
    const retrievedSourceIds: string[] = [];
    const uniqueSources = new Map<string, { lawName: string; articleNumber?: string }>();
    for (const s of analysis.sources) {
      const key = `${s.lawName}::${s.articleNumber ?? ""}`;
      if (!uniqueSources.has(key)) {
        uniqueSources.set(key, { lawName: s.lawName, articleNumber: s.articleNumber });
      }
    }
    for (const [, s] of uniqueSources) {
      try {
        const exact = s.articleNumber
          ? await prisma.legalCorpus.findFirst({
              where: { lawName: s.lawName, articleNumber: s.articleNumber },
              select: { id: true },
            })
          : null;
        if (exact) {
          retrievedSourceIds.push(exact.id);
          continue;
        }
        const byName = await prisma.legalCorpus.findFirst({
          where: { OR: [{ lawName: s.lawName }, { lawNameEn: s.lawName }] },
          select: { id: true },
        });
        if (byName) retrievedSourceIds.push(byName.id);
      } catch {
        // Non-fatal: skip unresolvable citation.
      }
    }

    let practiceAreaId: string | null = null;
    if (structured.practice_area) {
      const pa = await prisma.practiceArea.findUnique({
        where: { slug: structured.practice_area },
        select: { id: true },
      });
      practiceAreaId = pa?.id ?? null;
    }
    let jurisdictionId: string | null = null;
    if (structured.jurisdiction.country) {
      const j = await prisma.jurisdiction.findFirst({
        where: {
          country: { equals: structured.jurisdiction.country, mode: "insensitive" },
          ...(structured.jurisdiction.city ? { city: { equals: structured.jurisdiction.city, mode: "insensitive" } } : {}),
        },
        select: { id: true },
      });
      jurisdictionId = j?.id ?? null;
    }

    await prisma.legalIntake.update({
      where: { id: intakeId },
      data: {
        status: "completed",
        completedAt: new Date(),
        finalSummary: analysis.explanation,
        recommendedPracticeAreaId: practiceAreaId,
        recommendedJurisdictionId: jurisdictionId,
        recommendedLawyers: recommendedLawyers as unknown as object,
        // Decision C-8: structured FK array for change-impact analysis
        retrievedSourceIds,
        // Decision §6: placeholder for M2 service recommendations. Until the
        // Service catalog ships, we store an explicit empty array (not null)
        // so the field type stays consistent. Prisma.JsonNull would also
        // work, but an empty array is friendlier for client code reading.
        recommendedServices: [],
        confidence: analysis.confidence,
        safetyFlags: analysis.safetyFlags,
        model: process.env.GEMINI_TEXT_MODEL ?? "gemini-3.8-flash",
      },
    });

    // ── Decision C-6: write structured LegalIntakeRecommendedLawyer rows ─────
    // The JSON column above is kept for display (snapshot at finalization),
    // but this join table is the source of truth for FK-based validation.
    // POST /api/legal/matters uses this to validate that the chosen lawyerId
    // is in the recommended list. Best-effort: if a lawyer can't be resolved
    // (e.g., LawyerProfile deleted between finalization and matter creation),
    // the row is silently skipped.
    if (matches.length > 0) {
      try {
        await prisma.legalIntakeRecommendedLawyer.createMany({
          data: matches.map((m) => ({
            intakeId,
            lawyerProfileId: m.lawyerId,
            matchScore: m.matchScore,
            matchReasons: m.matchReasons as unknown as object,
          })),
          skipDuplicates: true, // idempotent on retries via the @@unique constraint
        });
      } catch (e) {
        // Non-fatal: the JSON snapshot in LegalIntake.recommendedLawyers still
        // holds the recommendations; only FK-based validation will fall back
        // to "lawyer not in recommended list" if this fails.
        console.warn(
          `[intake.finalize] failed to write LegalIntakeRecommendedLawyer rows for intake ${intakeId}:`,
          e instanceof Error ? e.message : String(e),
        );
      }
    }

    await auditIntakeEvent("intake.finalized", intakeId, session.id, {
      confidence: analysis.confidence,
      sourceCount: analysis.sources.length,
      retrievedSourceCount: retrievedSourceIds.length,
      needsLawyer: analysis.needsLawyer,
    });

    let question = null;
    if (createQuestion) {
      const { generateSlug, ensureUniqueSlug, generateSeoTitle, generateSeoDescription } = await import("@/lib/legal/qa");
      const titleText = structured.legal_issue ?? intake.rawText.slice(0, 60);
      const baseSlug = generateSlug(titleText);
      const slug = await ensureUniqueSlug(baseSlug);
      const piiResult = await import("@/lib/legal/pii").then((m) => m.detectPii(intake.rawText));

      question = await prisma.legalQuestion.create({
        data: {
          slug,
          title: titleText.length > 80 ? titleText.slice(0, 77) + "…" : titleText,
          originalQuestion: intake.rawText,
          normalizedQuestion: piiResult.sanitized,
          language: intake.language,
          visibility,
          status: visibility === "public_q" ? "open_for_answers" : "submitted",
          practiceAreaId,
          jurisdictionId,
          legalIssue: structured.legal_issue,
          country: structured.jurisdiction.country,
          region: structured.jurisdiction.region,
          city: structured.jurisdiction.city,
          urgency: structured.urgency,
          userId: session.id,
          aiSummary: analysis.explanation.slice(0, 800),
          aiClassification: { issue: structured.legal_issue, confidence: analysis.confidence } as object,
          aiExplanation: analysis.explanation,
          aiDisclaimer: "هذه المعلومات لأغراض إعلامية عامة ولا تُشكل استشارة قانونية. لا تنشئ أي علاقة محاماة.",
          intakeId,
          seoTitle: visibility === "public_q" ? generateSeoTitle(titleText, structured.jurisdiction.country) : null,
          seoDescription: visibility === "public_q" ? generateSeoDescription(intake.rawText) : null,
          piiRedactedAt: piiResult.hasPii ? new Date() : null,
        },
      });

      await prisma.legalQuestion.update({
        where: { id: question.id },
        data: { intakeId },
      });

      await auditIntakeEvent("intake.created_question", intakeId, session.id, {
        questionId: question.id,
        visibility,
      });
    }

    // ── M2.3: Fetch recommended services (Decision §6) ─────────────────────
    // Deterministic — NOT LLM-generated. Same scoring logic as
    // POST /api/services/recommend (inlined here to avoid an HTTP roundtrip).
    let recommendedServices: Array<{
      id: string;
      slug: string;
      nameAr: string;
      nameEn: string;
      priceAed: number;
      estimatedHours: number | null;
      category: string;
      deliveryMode: string;
      score: number;
      reasons: string[];
    }> = [];
    try {
      const services = await prisma.service.findMany({
        where: { isActive: true, deliveryMode: { not: "unknown" } },
        include: {
          practiceArea: { select: { slug: true } },
        },
      });
      const paSlug = structured.practice_area ?? null;
      recommendedServices = services
        .map((svc) => {
          const reasons: string[] = [];
          let score = 0;
          if (paSlug && svc.practiceArea?.slug === paSlug) {
            score += 0.5;
            reasons.push(`practice_area_match:${paSlug}`);
          } else if (svc.practiceArea) {
            score += 0.1;
            reasons.push(`practice_area:${svc.practiceArea.slug}`);
          }
          if (svc.deliveryMode === "fully_remote") {
            score += 0.3;
            reasons.push("delivery:fully_remote");
          } else if (svc.deliveryMode === "hybrid") {
            score += 0.1;
            reasons.push("delivery:hybrid");
          }
          return {
            id: svc.id,
            slug: svc.slug,
            nameAr: svc.nameAr,
            nameEn: svc.nameEn,
            priceAed: svc.priceAed,
            estimatedHours: svc.estimatedHours,
            category: svc.category,
            deliveryMode: svc.deliveryMode,
            score,
            reasons,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);
    } catch (e) {
      console.warn("[intake.finalize] failed to fetch recommended services:", e instanceof Error ? e.message : String(e));
    }

    return NextResponse.json({
      intakeId,
      analysis,
      recommendedLawyers: matches,
      recommendedServices,
      practiceAreaId,
      jurisdictionId,
      question: question ? { id: question.id, slug: question.slug } : null,
    });
  } catch (e) {
    return handleApiError("legal-intake.finalize", e);
  }
}
