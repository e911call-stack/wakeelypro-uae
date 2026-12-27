// scripts/seed-qa-scenarios.ts
//
// Publishes the 50 scenario-based legal Q&A (data/qa-case-scenarios.ts)
// into the public Q&A section (/questions) through the SHARED publisher
// engine (src/lib/legal/qa-publish.ts — the same engine `npm run qa:publish`
// uses for data/qa-content.ts):
//   - One LegalQuestion per scenario: visibility "public_q", sourceType
//     "editorial", status "answered", grounded via retrievedSourceIds
//     (LegalCorpus ids from data/uae-corpus.ts).
//   - One editorial LegalAnswer per question (answerType "editorial", no
//     lawyer attached — required while LAWYER_ANSWERS_ENABLED = false).
//   - Article-level AnswerCitation rows with the official
//     uaelegislation.gov.ae URL per cited article.
//
// Idempotent: upserts by slug and deterministic answer/citation IDs, so
// re-running updates in place and never duplicates.
//
// Usage:
//   npm run qa:scenarios                       # publish (needs DATABASE_URL)
//   npm run qa:scenarios -- --dry-run          # validate data only, no DB
//   DATABASE_URL=... npx tsx scripts/seed-qa-scenarios.ts
//
// Author: a dedicated, clearly-labelled editorial system account
// ("فريق WakeelyPro التحريري") — never a fictional lawyer.

import { QA_CASE_SCENARIOS } from "../data/qa-case-scenarios";
import { publishQaContent } from "../src/lib/legal/qa-publish";
import { buildCitationRows } from "../src/lib/legal/qa-editorial";

const EDITORIAL_PHONE = "+971500000000";
const EDITORIAL_NAME = "فريق WakeelyPro التحريري";

const dryRun = process.argv.slice(2).includes("--dry-run");

/** Offline validation — no DB access. Mirrors the engine's own fail-fast rules. */
function validateOffline(): void {
  const problems: string[] = [];
  const seenSlugs = new Set<string>();
  const areaCounts = new Map<string, number>();

  for (const item of QA_CASE_SCENARIOS) {
    if (seenSlugs.has(item.slug)) problems.push(`duplicate slug: ${item.slug}`);
    seenSlugs.add(item.slug);

    if (!/^qa-uae-[a-z0-9-]+$/.test(item.slug)) {
      problems.push(`${item.slug}: slug does not match the editorial slug pattern`);
    }
    if (!/^AE(-DU|-AZ)?$/.test(item.jurisdictionCode)) {
      problems.push(`${item.slug}: invalid jurisdictionCode ${item.jurisdictionCode}`);
    }
    try {
      buildCitationRows(item);
    } catch (e) {
      problems.push(e instanceof Error ? e.message : String(e));
    }
    areaCounts.set(item.practiceAreaSlug, (areaCounts.get(item.practiceAreaSlug) ?? 0) + 1);
  }

  console.log(`[qa-scenarios] ${QA_CASE_SCENARIOS.length} scenario items loaded.`);
  console.log(
    `[qa-scenarios] by practice area: ${[...areaCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([slug, n]) => `${slug}=${n}`)
      .join(", ")}`,
  );

  if (problems.length) {
    console.error("[qa-scenarios] FAIL — data problems found:");
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
}

async function publish(): Promise<void> {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();

  try {
    // Editorial author — a clearly-labelled system account (CITIZEN role),
    // shown as the asker on the public question pages.
    const editorial = await prisma.user.upsert({
      where: { phone: EDITORIAL_PHONE },
      update: { name: EDITORIAL_NAME },
      create: {
        phone: EDITORIAL_PHONE,
        name: EDITORIAL_NAME,
        role: "CITIZEN",
        isVerified: true,
      },
    });

    const result = await publishQaContent(prisma, editorial.id, QA_CASE_SCENARIOS);
    console.log(
      `[qa-scenarios] ✓ ${result.questions} questions, ${result.answers} editorial answers, ` +
      `${result.citations} citations (${result.staleCitationsRemoved} stale citations removed).`,
    );
    console.log("[qa-scenarios] Published — visible at /questions (public_q, moderation ok).");
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  validateOffline();
  if (dryRun) {
    console.log("[qa-scenarios] dry-run complete — data valid, nothing written to the DB.");
    return;
  }
  if (!process.env.DATABASE_URL) {
    console.error("[qa-scenarios] DATABASE_URL is required to publish (or pass --dry-run).");
    process.exit(1);
  }
  await publish();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
