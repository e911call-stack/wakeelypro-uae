import { PrismaClient } from "@prisma/client";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { CORPUS, describeArticle, withCorpusDefaults } from "../data/uae-corpus";
import { QA_CASE_SCENARIOS } from "../data/qa-case-scenarios";
import { publishQaContent } from "../src/lib/legal/qa-publish";

const prisma = new PrismaClient();
const genAI = process.env.GEMINI_API_KEY ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY) : null;
const EMBED_MODEL = "gemini-embedding-001";
const EMBED_DIM = 768;
const SLEEP_MS = 200;

async function embed(text: string): Promise<number[] | null> {
  if (!genAI) return null;
  try {
    const cleaned = text.replace(/\s+/g, " ").trim().slice(0, 8000);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent`;
    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY!,
      },
      body: JSON.stringify({
        content: { parts: [{ text: cleaned }] },
        outputDimensionality: EMBED_DIM,
      }),
    });
    if (!r.ok) {
      console.warn(`[seed] embed HTTP ${r.status}`);
      return null;
    }
    const j = (await r.json()) as { embedding?: { values?: number[] } };
    return j.embedding?.values ?? null;
  } catch (e: unknown) {
    console.warn(`[seed] embed failed for "${text.slice(0, 40)}…":`, e instanceof Error ? e.message : String(e));
    return null;
  }
}

async function main() {
  const isProd = process.env.NODE_ENV === "production";
  console.log(`Seeding database${isProd ? " (production mode — skipping demo users)" : " (dev mode)"}…`);
  if (genAI) console.log("  • Gemini configured → will generate embeddings");
  else console.log("  • No GEMINI_API_KEY → corpus will be seeded without embeddings (RAG disabled)");

  // ----- Admin user -----
  // In production: ADMIN_SEED_PHONE MUST be set (refuse to seed a default phone
  // that would be publicly known). In dev: fall back to +971570000000.
  // Previously the seed shipped a default admin phone in .env.example AND
  // the DEPLOYMENT.md told operators to run db:seed against production —
  // combined with the OTP bypass, this was a default-credentials attack.
  let adminPhone: string;
  if (isProd) {
    if (!process.env.ADMIN_SEED_PHONE) {
      throw new Error(
        "[seed] ADMIN_SEED_PHONE is required in production. Set it to a real, private phone number.",
      );
    }
    adminPhone = process.env.ADMIN_SEED_PHONE;
  } else {
    adminPhone = process.env.ADMIN_SEED_PHONE ?? "+971570000000";
  }
  // ADMIN_SEED_EMAIL — added 2026-08-21 when phone/SMS OTP login was
  // disabled (see docs/AUTH_DECISIONS.md). The admin user was previously
  // phone-only, which locks them out now that phone login no longer works.
  // Set this env var so the admin can log in via email OTP / magic link.
  // Stored lowercased + trimmed: every auth lookup normalizes the input
  // (src/lib/auth-user.ts:93), so a mixed-case seed row would never match
  // at login and the first login would silently create a separate CITIZEN
  // account instead — the original super-admin lockout trigger.
  const adminEmail = process.env.ADMIN_SEED_EMAIL
    ? process.env.ADMIN_SEED_EMAIL.trim().toLowerCase()
    : undefined;
  if (isProd && !adminEmail) {
    console.warn(
      "  ⚠ ADMIN_SEED_EMAIL is not set. Phone/SMS OTP login is disabled " +
      "(see docs/AUTH_DECISIONS.md), so the admin user will have no way to " +
      "log in until an email is set on their User row. Set ADMIN_SEED_EMAIL " +
      "and re-run the seed, or update the row directly.",
    );
  }
  const admin = await prisma.user.upsert({
    where: { phone: adminPhone },
    update: adminEmail ? { email: adminEmail } : {},
    create: {
      phone: adminPhone,
      email: adminEmail ?? null,
      name: "مشرف النظام",
      role: "ADMIN",
      isVerified: true,
    },
  });
  // Phase-12 RBAC: the seeded admin must be a SUPER_ADMIN. A plain ADMIN has
  // no staff:manage / roles:manage / settings:write / security:manage
  // permissions (those are SUPER_ADMIN-only), so without this a freshly
  // deployed system has NO account that can manage staff or roles — an
  // admin-panel lockout with no in-app escape. Only elevates when staffRole
  // is unset, so a deliberately re-roled admin row is left alone.
  if (!admin.staffRole) {
    await prisma.user.update({
      where: { id: admin.id },
      data: { staffRole: "SUPER_ADMIN" },
    });
    console.log("  • Seeded admin promoted to SUPER_ADMIN (staffRole was unset).");
  }
  console.log(`  • Admin user: ${admin.name} (${adminPhone}${adminEmail ? `, ${adminEmail}` : ""})`);

  // ----- Demo users (dev/staging only — never seed in production) -----
  let sami: { id: string } | null = null;
  let layla: { id: string } | null = null;
  let ahmedUser: { id: string } | null = null;
  if (!isProd) {
    sami = await prisma.user.upsert({
      where: { phone: "+971591234567" },
      update: {},
      create: { phone: "+971591234567", name: "سامي العلي", role: "CITIZEN", isVerified: true },
    });

    layla = await prisma.user.upsert({
      where: { phone: "+971595551122" },
      update: {},
      create: { phone: "+971595551122", name: "ليلى حسن", role: "CITIZEN", isVerified: true },
    });

    // The demo lawyer is a FICTIONAL account. It is never created unless
    // SEED_DEMO_LAWYER=true is set explicitly (local dev only) so that no
    // invented lawyer can ever appear in the directory of a real deployment.
    if (process.env.SEED_DEMO_LAWYER === "true") ahmedUser = await prisma.user.upsert({
      where: { phone: "+971590000001" },
      update: {},
      create: { phone: "+971590000001", name: "Attorney ABDC", role: "LAWYER", isVerified: true },
    });
  }

  // ----- Lawyer profile + demo analysis (dev/staging only) -----
  if (!isProd && ahmedUser && sami) {
    await prisma.lawyerProfile.upsert({
      where: { userId: ahmedUser.id },
      update: {},
      create: {
        userId: ahmedUser.id,
        barNumber: "DEMO-UAE-001",
        bio: { ar: "محامٍ إماراتي مرخص بخبرة 12 عاماً في قضايا العمل والإيجار.", en: "Licensed UAE lawyer with 12 years of experience." },
        specialties: ["labor", "rental"],
        cities: ["Dubai", "Sharjah"],
        hourlyRate: 600,
        yearsExperience: 12,
        successStories: 312,
        rating: 4.9,
        totalReviews: 142,
        verified: true,
        isAvailable: true,
        languages: ["ar", "en"],
      },
    });

    // ----- Sample analysis -----
    const doc = await prisma.document.upsert({
      where: { id: "seed-doc-1" },
      update: {},
      create: {
        id: "seed-doc-1",
        userId: sami.id,
        fileUrl: "https://example.com/seed/rental.pdf",
        fileType: "pdf",
        title: "عقد إيجار شقة في جميرا، دبي (إيجاري)",
        documentType: "rental",
        status: "REVIEWED",
        contentExcerpt: "عقد إيجار سكني في جميرا، دبي لمدة سنة، بقيمة 4,500 درهم شهرياً، مسجل بنظام إيجاري…",
      },
    });

    await prisma.analysis.upsert({
      where: { id: "seed-analysis-1" },
      update: {},
      create: {
        id: "seed-analysis-1",
        documentId: doc.id,
        userId: sami.id,
        documentType: "rental",
        documentTitle: doc.title,
        summary: "عقد إيجار سكني في جميرا، دبي لمدة سنة، بقيمة 4,500 درهم شهرياً (مسجل بنظام إيجاري). يحتوي العقد على بنود قابلة للتفاوض.",
        rights: [
          "الحق باسترداد كامل مبلغ الضمان عند نهاية العقد.",
          "الحق بإخطار خطي قبل 90 يوماً من تاريخ انتهاء العقد.",
          "الحق بالخصم من الإيجار في حال تعطّل خدمات أساسية.",
        ],
        obligations: ["دفع الإيجار في بداية كل شهر.", "الامتناع عن إحداث تغييرات إنشائية دون موافقة."],
        risks: [
          { text: "بند الإخلاء المبكر يفرض غرامة 3 أشهر.", severity: "high" },
          { text: "بند الصيانة يُلزم المستأجر بإصلاحات كبيرة.", severity: "medium" },
        ],
        lawyerScore: "MEDIUM",
        lawyerReason: "بعض البنود قابلة للتفاوض.",
        nextSteps: [
          { title: "تفاوض على البند 6", description: "اطلب تخفيض غرامة الإخلاء.", isPaid: false },
          { title: "استشارة محامٍ", description: "30 دقيقة مع محامٍ متخصص.", isPaid: true },
        ],
        sources: [
          { lawName: "قانون المعاملات المدنية الاتحادي", articleNumber: "المادة 685", excerpt: "الإيجار عقد يلتزم به المؤجر أن يمكن المستأجر من الانتفاع بشيء معين لمدة معينة مقابل أجرة معلومة." },
        ],
        confidenceScore: 0.87,
        reviewStatus: "APPROVED",
        reviewedById: ahmedUser.id,
      },
    });
  }

  // ----- Legal corpus (with embeddings) — sourced from data/uae-corpus.ts -----
  console.log(`  • Loading ${CORPUS.length} corpus articles…`);
  let embedded = 0;
  for (const raw of CORPUS) {
    const a = withCorpusDefaults(raw);
    const text = `${a.lawName} ${a.articleNumber ?? ""} ${a.title}. ${a.content}`;
    const embedding = await embed(text);

    await prisma.legalCorpus.upsert({
      where: { id: a.id },
      update: {
        lawName: a.lawName,
        lawNameEn: a.lawNameEn ?? null,
        jurisdictionCode: a.jurisdictionCode ?? "AE",
        lawNumber: a.lawNumber ?? null,
        lawType: a.lawType,
        articleNumber: a.articleNumber,
        title: a.title,
        content: a.content,
        metadata: a.metadata ?? { source: "manual-curation" } as object,
        status: a.status,
        effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
        effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
        amendedBy: a.amendedBy ?? null,
        supersededBy: a.supersededBy ?? null,
        sourceUrl: a.sourceUrl ?? null,
        lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
      },
      create: {
        id: a.id,
        lawName: a.lawName,
        lawNameEn: a.lawNameEn ?? null,
        jurisdictionCode: a.jurisdictionCode ?? "AE",
        lawNumber: a.lawNumber ?? null,
        lawType: a.lawType,
        articleNumber: a.articleNumber,
        title: a.title,
        content: a.content,
        metadata: a.metadata ?? { source: "manual-curation" } as object,
        status: a.status,
        effectiveFrom: a.effectiveFrom ? new Date(a.effectiveFrom) : null,
        effectiveTo: a.effectiveTo ? new Date(a.effectiveTo) : null,
        amendedBy: a.amendedBy ?? null,
        supersededBy: a.supersededBy ?? null,
        sourceUrl: a.sourceUrl ?? null,
        lastCheckedAt: a.lastCheckedAt ? new Date(a.lastCheckedAt) : new Date(),
      },
    });

    if (embedding && embedding.length === EMBED_DIM) {
      const vec = "[" + embedding.join(",") + "]";
      await prisma.$executeRawUnsafe(
        `UPDATE "LegalCorpus" SET embedding = $1::vector WHERE id = $2`,
        vec,
        a.id,
      );
      embedded++;
    }
    await new Promise((r) => setTimeout(r, SLEEP_MS));
  }
  console.log(`  ✓ ${embedded}/${CORPUS.length} articles embedded (${describeArticle(CORPUS[0])} … ${describeArticle(CORPUS[CORPUS.length - 1])})`);

  // ----- Legal Intelligence Layer: taxonomy, sample Q&A -----
  console.log("  • Seeding Legal Intelligence Layer taxonomy + sample Q&A…");
  await seedLegalIntelligenceLayer(prisma, sami, layla, ahmedUser, admin, isProd);

  console.log("Seed complete.");
}

async function seedLegalIntelligenceLayer(
  prisma: PrismaClient,
  sami: { id: string } | null,
  layla: { id: string } | null,
  ahmedUser: { id: string } | null,
  admin: { id: string },
  isProd: boolean,
) {
  type PASeed = { slug: string; ar: string; en: string; descAr?: string; descEn?: string; parent?: string };
  const areas: PASeed[] = [
    { slug: "civil", ar: "القانون المدني", en: "Civil Law", descAr: "الالتزامات، العقود، التعويض.", descEn: "Obligations, contracts, damages." },
    { slug: "criminal", ar: "القانون الجنائي", en: "Criminal Law", descAr: "الجرائم، الإجراءات الجزائية.", descEn: "Crimes, criminal procedure." },
    { slug: "family", ar: "قانون الأسرة", en: "Family Law", descAr: "الزواج، الطلاق، الحضانة، النفقة.", descEn: "Marriage, divorce, custody, alimony." },
    { slug: "employment", ar: "قانون العمل", en: "Employment Law", descAr: "علاقات العمل، الأجور، الإنهاء.", descEn: "Employment relations, wages, termination." },
    { slug: "real-estate", ar: "العقارات", en: "Real Estate", descAr: "ملكية العقارات، التسجيل، الانتقال.", descEn: "Property ownership, registration, transfer." },
    { slug: "landlord-tenant", ar: "الإيجار والمستأجر", en: "Landlord/Tenant", descAr: "علاقة المالك والمستأجر، الإخلاء، الضمان.", descEn: "Landlord-tenant relations, eviction, deposit.", parent: "real-estate" },
    { slug: "commercial", ar: "القانون التجاري", en: "Commercial Law", descAr: "الشركات، الأوراق التجارية.", descEn: "Companies, commercial paper." },
    { slug: "corporate", ar: "قانون الشركات", en: "Corporate Law", descAr: "تأسيس الشركات، الحوكمة.", descEn: "Incorporation, governance.", parent: "commercial" },
    { slug: "contract", ar: "قانون العقود", en: "Contract Law", descAr: "إبرام العقود، الإخلال، التعويض.", descEn: "Formation, breach, remedies." },
    { slug: "consumer", ar: "حماية المستهلك", en: "Consumer Protection", descAr: "حقوق المستهلك، الضمان، الغش التجاري.", descEn: "Consumer rights, warranties, fraud." },
    { slug: "banking", ar: "القانون المصرفي", en: "Banking/Finance", descAr: "البنوك، القروض، الفوائد.", descEn: "Banks, loans, interest." },
    { slug: "insurance", ar: "التأمين", en: "Insurance", descAr: "عقود التأمين، التعويض.", descEn: "Insurance contracts, claims." },
    { slug: "ip", ar: "الملكية الفكرية", en: "Intellectual Property", descAr: "العلامات، براءات الاختراع، حق المؤلف.", descEn: "Trademarks, patents, copyright." },
    { slug: "tech", ar: "قانون التكنولوجيا", en: "Technology Law", descAr: "التكنولوجيا، الإنترنت، المنصات.", descEn: "Technology, internet, platforms." },
    { slug: "data-protection", ar: "حماية البيانات", en: "Data Protection", descAr: "الخصوصية، حماية البيانات الشخصية.", descEn: "Privacy, personal data protection." },
    { slug: "e-transactions", ar: "المعاملات الإلكترونية", en: "Electronic Transactions", descAr: "التوقيع الإلكتروني، السجلات الإلكترونية.", descEn: "E-signatures, electronic records." },
    { slug: "immigration", ar: "الهجرة", en: "Immigration", descAr: "الإقامة، الجنسية، اللجوء.", descEn: "Residency, citizenship, asylum." },
    { slug: "tax", ar: "الضرائب", en: "Tax", descAr: "الضرائب، التقارير الضريبية.", descEn: "Taxes, reporting." },
    { slug: "administrative", ar: "القانون الإداري", en: "Administrative Law", descAr: "القرارات الإدارية، الطعن.", descEn: "Administrative decisions, appeals." },
    { slug: "traffic", ar: "المخالفات المرورية", en: "Traffic", descAr: "المخالفات، الرخص، الحوادث.", descEn: "Violations, licenses, accidents." },
    { slug: "personal-injury", ar: "إصابات الشخص", en: "Personal Injury", descAr: "إصابات الجسم، التعويض.", descEn: "Bodily injury, compensation." },
    { slug: "inheritance", ar: "المواريث", en: "Inheritance", descAr: "التركة، الوصية، الفروض.", descEn: "Estates, wills, shares." },
    { slug: "estate-planning", ar: "تخطيط التركات", en: "Estate Planning", descAr: "الوصايا، الصكوك.", descEn: "Wills, trusts." },
    { slug: "litigation", ar: "التقاضي", en: "Litigation", descAr: "إجراءات المحاكم، الاستئناف.", descEn: "Court procedure, appeals." },
    { slug: "enforcement", ar: "تنفيذ الأحكام", en: "Enforcement", descAr: "تنفيذ الأحكام القضائية.", descEn: "Enforcement of judgments." },
    { slug: "foreign-judgments", ar: "الأحكام الأجنبية", en: "Foreign Judgments", descAr: "الاعتراف بالأحكام الأجنبية.", descEn: "Recognition of foreign judgments." },
    { slug: "arbitration", ar: "التحكيم", en: "Arbitration", descAr: "التحكيم التجاري.", descEn: "Commercial arbitration." },
    { slug: "mediation", ar: "الوساطة", en: "Mediation", descAr: "الوساطة وحل النزاعات.", descEn: "Mediation and dispute resolution." },
  ];

  const paBySlug: Record<string, { id: string }> = {};
  for (const a of areas) {
    const parentId = a.parent ? paBySlug[a.parent]?.id : null;
    const created = await prisma.practiceArea.upsert({
      where: { slug: a.slug },
      update: { nameAr: a.ar, nameEn: a.en, descriptionAr: a.descAr ?? null, descriptionEn: a.descEn ?? null, parentId: parentId ?? null },
      create: { slug: a.slug, nameAr: a.ar, nameEn: a.en, descriptionAr: a.descAr ?? null, descriptionEn: a.descEn ?? null, parentId: parentId ?? null, isActive: true, sortOrder: 0 },
    });
    paBySlug[a.slug] = created;
  }
  console.log(`    ✓ ${Object.keys(paBySlug).length} practice areas`);

  type JSeed = { code: string; ar: string; en: string; country: string; region?: string; city?: string; parent?: string };
  const js: JSeed[] = [
    { code: "AE", ar: "الإمارات العربية المتحدة", en: "United Arab Emirates", country: "UAE" },
    { code: "AE-DU", ar: "دبي", en: "Dubai", country: "UAE", region: "Emirate of Dubai", city: "Dubai", parent: "AE" },
    { code: "AE-AZ", ar: "أبوظبي", en: "Abu Dhabi", country: "UAE", region: "Emirate of Abu Dhabi", city: "Abu Dhabi", parent: "AE" },
    { code: "AE-SH", ar: "الشارقة", en: "Sharjah", country: "UAE", region: "Emirate of Sharjah", city: "Sharjah", parent: "AE" },
    { code: "AE-AJ", ar: "عجمان", en: "Ajman", country: "UAE", region: "Emirate of Ajman", city: "Ajman", parent: "AE" },
    { code: "AE-FU", ar: "الفجيرة", en: "Fujairah", country: "UAE", region: "Emirate of Fujairah", city: "Fujairah", parent: "AE" },
    { code: "AE-RK", ar: "رأس الخيمة", en: "Ras Al Khaimah", country: "UAE", region: "Emirate of Ras Al Khaimah", city: "Ras Al Khaimah", parent: "AE" },
    { code: "AE-UQ", ar: "أم القيوين", en: "Umm Al Quwain", country: "UAE", region: "Emirate of Umm Al Quwain", city: "Umm Al Quwain", parent: "AE" },
  ];
  const jByCode: Record<string, { id: string }> = {};
  for (const j of js) {
    const parentId = j.parent ? jByCode[j.parent]?.id : null;
    const created = await prisma.jurisdiction.upsert({
      where: { code: j.code },
      update: { nameAr: j.ar, nameEn: j.en, country: j.country, region: j.region ?? null, city: j.city ?? null, parentId: parentId ?? null },
      create: { code: j.code, nameAr: j.ar, nameEn: j.en, country: j.country, region: j.region ?? null, city: j.city ?? null, parentId: parentId ?? null, isActive: true },
    });
    jByCode[j.code] = created;
  }
  console.log(`    ✓ ${Object.keys(jByCode).length} jurisdictions`);

  // ----- Demo Q&A (dev/staging only) -----
  if (!isProd && ahmedUser && sami && layla) {
    const ahmedLawyer = await prisma.lawyerProfile.findUnique({ where: { userId: ahmedUser.id } });
    if (ahmedLawyer) {
      for (const slug of ["landlord-tenant", "employment"]) {
        const pa = paBySlug[slug];
        if (pa) {
          await prisma.lawyerPracticeArea.upsert({
            where: { lawyerProfileId_practiceAreaId: { lawyerProfileId: ahmedLawyer.id, practiceAreaId: pa.id } },
            update: { isPrimary: slug === "landlord-tenant" },
            create: { lawyerProfileId: ahmedLawyer.id, practiceAreaId: pa.id, isPrimary: slug === "landlord-tenant" },
          });
        }
      }

      await prisma.lawyerReputation.upsert({
        where: { lawyerId: ahmedLawyer.id },
        update: {},
        create: {
          lawyerId: ahmedLawyer.id,
          totalAnswers: 1,
          acceptedAnswers: 1,
          totalHelpfulVotes: 4,
          responseRate: 0.92,
          profileCompleteness: 0.85,
          verifiedCredentials: true,
          successfulConsultations: 12,
          clientReviewsAvg: 4.9,
          clientReviewsCount: 142,
          score: 87.4,
          scoreBreakdown: { quality: 90, helpfulness: 88, verified: 100, response: 92, profile: 85, feedback: 92 },
          lastRecalculatedAt: new Date(),
        },
      });
    }

    const landlordQ = await prisma.legalQuestion.upsert({
      where: { slug: "landlord-eviction-3-days-dubai" },
      update: {},
      create: {
        slug: "landlord-eviction-3-days-dubai",
        title: "هل يجوز لمالك المنزل إخلائي خلال 3 أيام في دبي؟",
        originalQuestion: "أنا مستأجر في شقة في دبي. أخبرني المالك أمس أن عليّ إخلاء الشقة خلال 3 أيام لأنني اشتكيت من حالة المبنى. هل هذا قانوني؟",
        normalizedQuestion: "المستأجر في دبي يطلب منه المالك الإخلاء خلال 3 أيام بسبب الشكوى من حالة المبنى.",
        language: "ar",
        visibility: "public_q",
        status: "answered",
        practiceAreaId: paBySlug["landlord-tenant"]?.id,
        jurisdictionId: jByCode["AE-DU"]?.id,
        country: "UAE",
        region: "Dubai Emirate",
        city: "Dubai",
        urgency: "high",
        userId: sami.id,
        aiSummary: "الإخلاء خلال 3 أيام بإجراء ذاتي دون مسار رسمي أمام لجنة فض المنازعات الإيجارية في دبي لا يستند إلى القانون.",
        aiClassification: { issue: "إخلاء تعسفي", confidence: 0.88, sources: ["قانون المعاملات المدنية الاتحادي (25/2025) — المادة 685", "تسجيل عقود الإيجار في دبي (إيجاري)"] },
        aiExplanation: "وفق قانون المعاملات المدنية الاتحادي ونظام إيجاري في دبي، لا يجوز إخلاء المستأجر إلا بسبب نظامي وبإجراء رسمي أمام الجهة المختصة وبمهلة نظامية.",
        aiDisclaimer: "هذه المعلومات لأغراض إعلامية عامة ولا تُشكل استشارة قانونية.",
        seoTitle: "هل يجوز للمالك إخلاء المستأجر خلال 3 أيام في دبي؟ | أجوبة قانونية",
        seoDescription: "شرح قانوني حول مهلة الإخلاء ودور القضاء في النزاعات بين المالك والمستأجر في الإمارات.",
        answerCount: 1,
        helpfulCount: 4,
        viewCount: 18,
      },
    });

    if (ahmedLawyer) {
      await prisma.legalAnswer.upsert({
        where: { id: "seed-answer-1" },
        update: {},
        create: {
          id: "seed-answer-1",
          questionId: landlordQ.id,
          lawyerId: ahmedLawyer.id,
          userId: ahmedUser.id,
          body: "وفقاً لقانون المعاملات المدنية الاتحادي (المادة 685) ونظام إيجاري في دبي، لا يجوز للمالك إخلاء المستأجر بإجراء ذاتي خلال 3 أيام بسبب شكوى على حالة المبنى؛ الإخلاء يكون لسبب نظامي وبإجراء أمام لجنة فض المنازعات الإيجارية.",
          disclaimer: "هذا الرد لأغراض إعلامية عامة ولا يُنشئ علاقة محاماة بيننا.",
          language: "ar",
          jurisdictionId: jByCode["AE-DU"]?.id,
          moderationStatus: "ok",
          helpfulVotes: 4,
          isAccepted: true,
        },
      });
    }

    await prisma.legalQuestion.upsert({
      where: { slug: "unpaid-salary-two-months-uae" },
      update: {},
      create: {
        slug: "unpaid-salary-two-months-uae",
        title: "هل يحق لي رفع دعوى على صاحب العمل لتأخر راتبي شهرين؟",
        originalQuestion: "لم يتلقّ صاحب العمل راتبي منذ شهرين دون سبب واضح. ما هي الإجراءات القانونية المتاحة لي في الإمارات؟",
        normalizedQuestion: "تأخر صرف الراتب لمدة شهرين دون سبب في الإمارات.",
        language: "ar",
        visibility: "public_q",
        status: "open_for_answers",
        practiceAreaId: paBySlug["employment"]?.id,
        jurisdictionId: jByCode["AE"]?.id,
        country: "UAE",
        urgency: "medium",
        userId: layla.id,
        aiSummary: "وفق قانون تنظيم علاقات العمل الاتحادي (33/2021) يلتزم صاحب العمل بدفع الأجر في موعده، وتُقدَّم الشكوى العمالية لوزارة الموارد البشرية والتوطين.",
        aiClassification: { issue: "تأخر صرف الأجر", confidence: 0.92, sources: ["قانون تنظيم علاقات العمل الاتحادي (33/2021)"] },
        aiDisclaimer: "هذه المعلومات لأغراض إعلامية عامة ولا تُشكل استشارة قانونية.",
        seoTitle: "ما هي حقوق العامل عند تأخر الراتب في الإمارات؟ | أجوبة قانونية",
        seoDescription: "الإجراءات القانونية المتاحة للعامل عند تأخر صرف الراتب وفق قانون تنظيم علاقات العمل الاتحادي (33/2021).",
        viewCount: 7,
      },
    });

    console.log("    ✓ sample public Q&A seeded");
  } else {
    console.log("    (skipping demo Q&A in production seed)");
  }

  // Curated case-scenario Q&A + article-level citations (UAE Legislation Portal).
  // Runs in both dev and prod; deterministic slugs/IDs make it idempotent.
  console.log("  • Publishing curated Q&A with legal citations…");
  const published = await publishQaContent(prisma, admin.id);
  console.log(
    `    ✓ ${published.questions} questions, ${published.answers} editorial answers, ` +
    `${published.citations} citations (${published.staleCitationsRemoved} stale removed)`,
  );

  // The 50-item scenario-based series (data/qa-case-scenarios.ts) through the
  // same engine — same invariants, same citation rows, its own slugs.
  const scenarioPublished = await publishQaContent(prisma, admin.id, QA_CASE_SCENARIOS);
  console.log(
    `    ✓ ${scenarioPublished.questions} scenario questions, ${scenarioPublished.answers} editorial answers, ` +
    `${scenarioPublished.citations} citations (${scenarioPublished.staleCitationsRemoved} stale removed)`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
