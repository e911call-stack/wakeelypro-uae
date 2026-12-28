import { NextResponse } from "next/server";
import { z } from "zod";
import { verifySessionStrict } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { handleApiError } from "@/lib/api-error";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { getTemplateBySlug } from "@/lib/contracts/templates";
import { buildSavedContract, sanitizeAnswers } from "@/lib/contracts/save";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation. Client-supplied html / riskLevel
// are accepted and ignored for backward compatibility (see the SECURITY note
// inside POST) — the schema simply doesn't include them.
const Schema = z.object({
  templateSlug: z.string().min(1).max(200),
  answers: z.record(z.string(), z.string().max(10000)).optional(),
  locale: z.enum(["ar", "en"]).optional(),
});

export async function GET() {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const contracts = await prisma.generatedContract.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      include: {
        template: { select: { nameAr: true, nameEn: true, slug: true } },
      },
    });

    return NextResponse.json({
      contracts: contracts.map((c) => ({
        id: c.id,
        contractNumber: c.contractNumber,
        templateNameAr: c.template.nameAr,
        templateNameEn: c.template.nameEn,
        templateSlug: c.template.slug,
        status: c.status,
        riskLevel: c.riskLevel,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  } catch (e: unknown) {
    return handleApiError("user:contracts:list", e);
  }
}

export async function POST(request: Request) {
  try {
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Sprint 5: async limiter (shared across instances); in_memory on backend outage.
    const rl = await checkRateLimitAsync(`save_contract:${session.id}`, {
      perMinute: 5,
      perHour: 30,
    }, { onBackendError: "in_memory" });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "rate_limited", retryAfter: rl.retryAfter },
        { status: 429 },
      );
    }

    const parsed = Schema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "missing_fields", details: "templateSlug is required" },
        { status: 400 },
      );
    }
    const { templateSlug, answers: rawAnswers, locale: rawLocale } = parsed.data;

    // SECURITY — stored XSS fix (2026-10):
    // The document is REGENERATED server-side from the answers; the
    // client-supplied `html` (and risk level) are deliberately ignored.
    // Storing client HTML verbatim made generated_html a stored-XSS sink:
    // crafted markup would execute in the browser of anyone viewing the
    // saved contract (owner, reviewer, or admin).
    //
    // `_clientHtml` / `_clientRiskLevel` are NOT part of the validated schema —
    // they are silently dropped for backward-compatible request shape.
    const answers = sanitizeAnswers(rawAnswers);
    const locale: "ar" | "en" = rawLocale === "en" ? "en" : "ar";

    // Code-defined template — the single source of truth for regeneration.
    const staticTemplate = getTemplateBySlug(templateSlug);
    if (!staticTemplate) {
      return NextResponse.json(
        { error: "unknown_template", details: "templateSlug does not match a known template" },
        { status: 400 },
      );
    }

    const saved = buildSavedContract(staticTemplate, answers, locale);

    // Resolve template
    const template = await prisma.contractTemplate.findUnique({
      where: { slug: templateSlug },
      select: { id: true },
    });
    if (!template) {
      return NextResponse.json(
        { error: "template_not_found" },
        { status: 404 },
      );
    }

    // Generate contract number: CT-YYYY-XXXX
    //
    // H7 (audit Sprint 3): the contractNumber column is UNIQUE in the DB
    // (GeneratedContract_contractNumber_key), but this code computed
    // "last number + 1" OUTSIDE any transaction. Two concurrent requests
    // both read the same last row, both computed the same number, and the
    // second INSERT died with a P2002 → the user saw a 500 internal_error
    // instead of their contract.
    //
    // Fix: keep the cheap read for the initial guess, but catch P2002 and
    // RETRY with an incremented number (the DB's unique index is the true
    // serialization point). After 5 collisions, give up with a clean 409.
    const year = new Date().getFullYear();
    const prefix = `CT-${year}-`;

    const lastContract = await prisma.generatedContract.findFirst({
      where: { contractNumber: { startsWith: prefix } },
      orderBy: { contractNumber: "desc" },
      select: { contractNumber: true },
    });

    let nextNum = 1;
    if (lastContract) {
      const parts = lastContract.contractNumber.split("-");
      const lastNum = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(lastNum)) nextNum = lastNum + 1;
    }

    type CreatedContract = Awaited<ReturnType<typeof prisma.generatedContract.create>>;
    let contract: CreatedContract | undefined;
    const MAX_ATTEMPTS = 5;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const contractNumber = `${prefix}${String(nextNum).padStart(4, "0")}`;
      try {
        contract = await prisma.generatedContract.create({
          data: {
            contractNumber,
            templateId: template.id,
            userId: session.id,
            status: "draft",
            answersJson: answers,
            generatedHtml: saved.html,
            riskLevel: saved.riskLevel,
            riskFactors: saved.riskFactors,
            lawyerReviewRecommended: saved.lawyerReviewRecommended,
          },
        });
        break; // success
      } catch (e) {
        // P2002 = unique constraint violation → another concurrent request
        // claimed this number between our read and our write. Bump and retry.
        if ((e as { code?: string })?.code !== "P2002") throw e;
        if (attempt === MAX_ATTEMPTS) {
          return NextResponse.json(
            { error: "contract_number_conflict" },
            { status: 409 },
          );
        }
        nextNum++;
      }
    }

    // The loop only exits normally after a successful create (every other
    // path breaks, returns, or throws) — this guard satisfies the compiler.
    if (!contract) {
      return NextResponse.json({ error: "contract_number_conflict" }, { status: 409 });
    }

    return NextResponse.json(
      { contract: { id: contract.id, contractNumber: contract.contractNumber, status: contract.status } },
      { status: 201 },
    );
  } catch (e: unknown) {
    return handleApiError("user:contracts:create", e);
  }
}
