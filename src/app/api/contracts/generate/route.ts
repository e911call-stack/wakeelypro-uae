import { NextResponse } from "next/server";
import { z } from "zod";
import { getTemplateBySlug } from "@/lib/contracts/templates";
import { generateContract, buildFullContractHtml } from "@/lib/contracts/generate";
import { enforceRateLimit } from "@/lib/rate-limit";

// Sprint 4 (audit H4): Zod input validation — answers are bounded strings;
// each value is later escaped into the generated HTML document.
const Schema = z.object({
  slug: z.string().min(1).max(200),
  answers: z.record(z.string(), z.string().max(10000)),
  locale: z.enum(["ar", "en"]).optional(),
});

export async function POST(req: Request) {
  try {
    // Public wizard endpoint — IP rate-limited (no session required by design).
    const denied = await enforceRateLimit(req, { bucket: "contract-generate", perMinute: 10, perHour: 60 });
    if (denied) return denied;

    const parsed = Schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success || !parsed.data.answers) {
      return NextResponse.json(
        { error: "Missing slug or answers" },
        { status: 400 },
      );
    }
    const { slug, answers, locale = "ar" } = parsed.data;

    const template = getTemplateBySlug(slug);
    if (!template) {
      return NextResponse.json(
        { error: "Template not found" },
        { status: 404 },
      );
    }

    // Validate required fields
    const missing: string[] = [];
    for (const field of template.fields) {
      if (field.isRequired) {
        if (field.dependsOn && answers[field.dependsOn] !== field.dependsOnValue) {
          continue;
        }
        if (!answers[field.slug] || answers[field.slug].trim() === "") {
          missing.push(locale === "ar" ? field.labelAr : field.labelEn);
        }
      }
    }

    if (missing.length > 0) {
      return NextResponse.json(
        {
          error: "Missing required fields",
          missing,
          message:
            locale === "ar"
              ? `يرجى تعبئة الحقول التالية: ${missing.join(", ")}`
              : `Please fill the following fields: ${missing.join(", ")}`,
        },
        { status: 422 },
      );
    }

    const result = generateContract(template, answers);

    // Full standalone print document (doctype + print styles + disclaimer).
    // buildFullContractHtml escapes the title and generateContract escapes
    // every user-supplied answer, so the returned HTML is safe to render.
    const fullHtml = buildFullContractHtml(result, template.nameAr, locale);

    return NextResponse.json({
      contractNumber: fullHtml.match(/CT-\d+-\d+/)?.[0] || "",
      html: fullHtml,
      riskLevel: result.riskLevel,
      riskFactors: result.riskFactors,
      lawyerReviewRecommended: result.lawyerReviewRecommended,
      templateName: template.nameAr,
      templateNameEn: template.nameEn,
    });
  } catch (error) {
    console.error("Contract generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate contract" },
      { status: 500 },
    );
  }
}
