import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation — userFacts is now strictly typed
// (previously age/documents/priorSteps could be any JSON); matterId is a
// Prisma FK so it is validated before the eligibilityCheck insert.
const Schema = z.object({
  matterId: z.string().max(100).optional(),
  userFacts: z
    .object({
      jurisdiction: z.string().max(100).optional(),
      age: z.number().int().min(0).max(150).optional(),
      documents: z.array(z.string().max(100)).max(50).optional(),
      priorSteps: z.array(z.string().max(100)).max(50).optional(),
    })
    .optional(),
});

/**
 * POST /api/services/[slug]/eligibility
 * Evaluate the current user's eligibility for a service. Rule-based — NEVER
 * LLM-generated (Decision §8).
 *
 * Input: { matterId?, userFacts?: { jurisdiction?, age?, documents?, priorSteps? } }
 * Output: { eligible: boolean, checkedRules: [...], missingRequirements: [...], recommendation: "proceed"|"review" }
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "service-eligibility", identity: session.id, perMinute: 20, perHour: 120 });
    if (denied) return denied;
    const { slug } = await params;
    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    const body = parsed.data;

    const service = await prisma.service.findUnique({
      where: { slug },
      select: {
        id: true,
        isActive: true,
        deliveryMode: true,
        jurisdictionId: true,
        eligibilityRules: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
      },
    });

    if (!service) return NextResponse.json({ error: "service_not_found" }, { status: 404 });
    if (!service.isActive) return NextResponse.json({ error: "service_not_active" }, { status: 400 });

    // If deliveryMode is unknown, eligibility is unknown — the user must wait
    // for an admin to set the delivery mode before ordering.
    if (service.deliveryMode === "unknown") {
      return NextResponse.json({
        eligible: false,
        checkedRules: [],
        missingRequirements: ["وضع التسليم غير محدد لهذه الخدمة بعد. يرجى المحاولة لاحقاً."],
        recommendation: "review",
      });
    }

    // Build user facts from the body
    const userFacts = body.userFacts ?? {};
    const facts: {
      jurisdiction?: string;
      age?: number;
      documents: string[];
      priorSteps: string[];
    } = {
      jurisdiction: userFacts.jurisdiction,
      age: userFacts.age,
      documents: userFacts.documents ?? [],
      priorSteps: userFacts.priorSteps ?? [],
    };

    const checkedRules: Array<{
      ruleKey: string;
      ruleValue: string;
      passed: boolean;
      actualValue: string;
      descriptionAr?: string | null;
    }> = [];
    const missingRequirements: string[] = [];

    // Evaluate each rule
    for (const rule of service.eligibilityRules) {
      let passed = false;
      let actualValue = "";

      switch (rule.kind) {
        case "jurisdiction": {
          actualValue = facts.jurisdiction ?? "";
          passed = actualValue.toLowerCase() === rule.ruleValue.toLowerCase();
          if (!passed) {
            missingRequirements.push(`الولاية القضائية المطلوبة: ${rule.ruleValue}`);
          }
          break;
        }
        case "age": {
          const minAge = parseInt(rule.ruleValue, 10);
          actualValue = facts.age !== undefined ? String(facts.age) : "غير محدد";
          passed = facts.age !== undefined && facts.age >= minAge;
          if (!passed) {
            missingRequirements.push(`العمر الأدنى: ${rule.ruleValue} سنة`);
          }
          break;
        }
        case "residency": {
          actualValue = facts.jurisdiction ?? "";
          passed = actualValue.toLowerCase() === rule.ruleValue.toLowerCase();
          if (!passed) {
            missingRequirements.push(`الإقامة في: ${rule.ruleValue}`);
          }
          break;
        }
        case "document_possession": {
          // ruleValue is a document type, e.g., "id" — check if it's in facts.documents
          actualValue = facts.documents.join(",");
          passed = facts.documents.includes(rule.ruleValue);
          if (!passed) {
            missingRequirements.push(`امتلاك المستند: ${rule.ruleValue}`);
          }
          break;
        }
        case "prior_step_done": {
          actualValue = facts.priorSteps.join(",");
          passed = facts.priorSteps.includes(rule.ruleValue);
          if (!passed) {
            missingRequirements.push(`إكمال الخطوة السابقة: ${rule.ruleValue}`);
          }
          break;
        }
        case "payment_received": {
          // For now, assume not paid (M4 will integrate with Payment table)
          actualValue = "false";
          passed = false;
          missingRequirements.push(`الدفعة المطلوبة: ${rule.ruleValue} AED`);
          break;
        }
        case "custom_rule": {
          // Custom rules are not evaluated by the engine — they're flagged for
          // manual review. The LLM may explain them but can't decide.
          actualValue = "custom";
          passed = false;
          missingRequirements.push(`قاعدة مخصصة: ${rule.descriptionAr ?? rule.ruleKey}`);
          break;
        }
      }

      checkedRules.push({
        ruleKey: rule.ruleKey,
        ruleValue: rule.ruleValue,
        passed,
        actualValue,
        descriptionAr: rule.descriptionAr,
      });
    }

    const eligible = checkedRules.length > 0 && checkedRules.every((r) => r.passed);
    const recommendation = eligible ? "proceed" : "review";

    // Persist the eligibility check (best-effort)
    try {
      await prisma.eligibilityCheck.create({
        data: {
          serviceId: service.id,
          userId: session.id,
          matterId: body.matterId ?? null,
          eligible: eligible ? "eligible" : "ineligible",
          checkedRules: checkedRules as object,
          missingRequirements,
        },
      });
    } catch (e) {
      console.warn("[eligibility] failed to persist check:", e instanceof Error ? e.message : String(e));
    }

    return NextResponse.json({
      eligible,
      checkedRules,
      missingRequirements,
      recommendation,
    });
  } catch (e) {
    return handleApiError("services.eligibility", e);
  }
}
