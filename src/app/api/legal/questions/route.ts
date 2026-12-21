import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { isFeatureEnabled } from "@/lib/admin/settings";
import { generateSlug, ensureUniqueSlug, generateSeoTitle, generateSeoDescription } from "@/lib/legal/qa";
import { detectPii } from "@/lib/legal/pii";
import { extractIntake } from "@/lib/legal/intake";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  title: z.string().trim(),
  body: z.string().trim(),
  visibility: z.enum(["public_q", "private_q", "ai_only"]).default("public_q"),
  practiceAreaSlug: z.string().max(100).optional(),
  jurisdictionCode: z.string().max(50).optional(),
  urgency: z.enum(["low", "medium", "high"]).optional(),
  anonymous: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const practiceAreaId = url.searchParams.get("practiceAreaId");
    const jurisdictionId = url.searchParams.get("jurisdictionId");
    const q = url.searchParams.get("q")?.trim();
    const status = url.searchParams.get("status") as "open_for_answers" | "answered" | null;
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 20)));
    const cursor = url.searchParams.get("cursor");

    const where: Record<string, unknown> = {
      visibility: "public_q",
      moderationStatus: { in: ["ok", "pending_review"] },
    };
    if (practiceAreaId) where.practiceAreaId = practiceAreaId;
    if (jurisdictionId) where.jurisdictionId = jurisdictionId;
    if (status) where.status = status;
    if (q && q.length >= 2) {
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { originalQuestion: { contains: q, mode: "insensitive" } },
        { aiSummary: { contains: q, mode: "insensitive" } },
      ];
    }

    const questions = await prisma.legalQuestion.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        slug: true,
        title: true,
        originalQuestion: true,
        status: true,
        urgency: true,
        country: true,
        city: true,
        answerCount: true,
        viewCount: true,
        helpfulCount: true,
        createdAt: true,
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
        user: { select: { name: true } },
        aiSummary: true,
      },
    });

    const nextCursor = questions.length > limit ? questions[limit - 1]?.id : null;
    return NextResponse.json({ questions: questions.slice(0, limit), nextCursor });
  } catch (e) {
    return handleApiError("legal-questions.list", e);
  }
}

export async function POST(req: NextRequest) {
  try {
    // Feature flag — admin can disable public Q&A platform-wide.
    if (!(await isFeatureEnabled("public_qa"))) {
      return NextResponse.json(
        { error: "feature_disabled", feature: "public_qa" },
        { status: 503 },
      );
    }

    const session = await requireSession();
    // Sprint 5: async limiter (shared across instances via Upstash). STAYS
    // fail-closed on backend outage — question creation triggers paid AI
    // extraction (extractIntake), same class as /api/analyze.
    const rl = await checkRateLimitAsync(`legal-question:${session.id}`, { perMinute: 3, perHour: 20 });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
      );
    }

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "title_length", min: 5, max: 200 }, { status: 400 });
    const { title, body: questionBody, visibility, practiceAreaSlug, jurisdictionCode, urgency, anonymous } = parsed.data;

    if (title.length < 5 || title.length > 200) return NextResponse.json({ error: "title_length", min: 5, max: 200 }, { status: 400 });
    if (questionBody.length < 20 || questionBody.length > 8000) return NextResponse.json({ error: "body_length", min: 20, max: 8000 }, { status: 400 });

    const pii = detectPii(questionBody);
    const sanitizedBody = pii.sanitized;

    let practiceAreaId: string | null = null;
    if (practiceAreaSlug) {
      const pa = await prisma.practiceArea.findUnique({ where: { slug: practiceAreaSlug }, select: { id: true } });
      practiceAreaId = pa?.id ?? null;
    }
    let jurisdictionId: string | null = null;
    let country: string | null = null;
    let region: string | null = null;
    let city: string | null = null;
    if (jurisdictionCode) {
      const j = await prisma.jurisdiction.findUnique({
        where: { code: jurisdictionCode },
        select: { id: true, country: true, region: true, city: true },
      });
      if (j) {
        jurisdictionId = j.id;
        country = j.country;
        region = j.region;
        city = j.city;
      }
    }

    let aiSummary = "";
    let aiClassification: { issue: string | null; confidence: number } | null = null;
    let legalIssue: string | null = null;
    try {
      const { structured } = await extractIntake(questionBody, []);
      aiSummary = structured.legal_issue ? `المسألة: ${structured.legal_issue}` : "";
      aiClassification = { issue: structured.legal_issue, confidence: structured.confidence };
      legalIssue = structured.legal_issue;
    } catch {
      // ignore AI errors
    }

    const baseSlug = generateSlug(title);
    const slug = await ensureUniqueSlug(baseSlug);
    const seoTitle = visibility === "public_q" ? generateSeoTitle(title, country, practiceAreaSlug) : null;
    const seoDescription = visibility === "public_q" ? generateSeoDescription(questionBody) : null;

    const question = await prisma.legalQuestion.create({
      data: {
        slug,
        title,
        originalQuestion: questionBody,
        normalizedQuestion: pii.hasPii ? sanitizedBody : questionBody,
        language: "ar",
        visibility,
        anonymousName: anonymous ? "زائر" : null,
        status: visibility === "public_q" ? "open_for_answers" : "submitted",
        practiceAreaId,
        jurisdictionId,
        legalIssue,
        country,
        region,
        city,
        urgency,
        userId: session.id,
        aiSummary,
        aiClassification: aiClassification as object,
        aiDisclaimer: "هذه المعلومات لأغراض إعلامية عامة ولا تُشكل استشارة قانونية. لا تنشئ أي علاقة محاماة.",
        piiRedactedAt: pii.hasPii ? new Date() : null,
        seoTitle,
        seoDescription,
      },
    });

    if (visibility === "public_q") {
      try {
        const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
        for (const admin of admins) {
          await notify({
            userId: admin.id,
            kind: "new_question",
            title: "سؤال قانوني جديد بانتظار المراجعة",
            body: title,
            link: `/admin/questions`,
            metadata: { questionId: question.id },
          });
        }
      } catch {
        // ignore
      }
    }

    return NextResponse.json({ question: { id: question.id, slug: question.slug } }, { status: 201 });
  } catch (e) {
    return handleApiError("legal-questions.create", e);
  }
}
