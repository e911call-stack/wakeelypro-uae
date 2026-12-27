/**
 * Standalone publisher for curated Arabic Q&A + article-level citations:
 *   npm run qa:publish
 *
 * Also invoked by `prisma/seed.ts` after the taxonomy seed, so a normal
 * `db:seed` keeps published Q&A and citations in sync with `data/qa-content.ts`.
 */
import { PrismaClient } from "@prisma/client";
import { publishQaContent } from "../src/lib/legal/qa-publish";

async function resolveAdminId(prisma: PrismaClient): Promise<string> {
  const email = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const phone = process.env.ADMIN_SEED_PHONE?.trim();

  if (email) {
    const byEmail = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (byEmail) return byEmail.id;
  }
  if (phone) {
    const byPhone = await prisma.user.findUnique({ where: { phone }, select: { id: true } });
    if (byPhone) return byPhone.id;
  }
  const anyAdmin = await prisma.user.findFirst({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (anyAdmin) return anyAdmin.id;
  throw new Error(
    "[qa:publish] no admin user found. Run `npm run db:seed` first, or set ADMIN_SEED_EMAIL / ADMIN_SEED_PHONE " +
    "to match an existing admin User row.",
  );
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const adminId = await resolveAdminId(prisma);
    const result = await publishQaContent(prisma, adminId);
    console.log(
      `[qa:publish] ✓ ${result.questions} questions, ${result.answers} editorial answers, ` +
      `${result.citations} citations (${result.staleCitationsRemoved} stale citations removed)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error("[qa:publish] failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
