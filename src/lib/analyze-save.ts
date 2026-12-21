import "server-only";
import { prisma } from "@/lib/db";
import type { Analysis, LegalSource } from "@/lib/types";

type SaveResult =
  | { ok: true; source: "prisma" }
  | { ok: false; reason: string; code?: string };

/**
 * Resolve the free-text citations in `analysis.sources` to `LegalCorpus.id` FKs
 * (Decision C-8). Best-effort: if a citation can't be matched, it's silently
 * skipped — the free-text version is still preserved in the `sources` Json
 * column for display.
 *
 * Strategy: for each citation, look up `LegalCorpus` by `(lawName, articleNumber)`
 * exact match first, then fall back to `lawName`-only match. We try both
 * Arabic and English names. Caps at 20 lookups to keep latency bounded.
 */
async function resolveSourceIds(sources: LegalSource[]): Promise<string[]> {
  if (!sources.length) return [];
  const ids = new Set<string>();
  const limited = sources.slice(0, 20);
  for (const s of limited) {
    if (!s.lawName) continue;
    try {
      // Try exact match on (lawName, articleNumber) first.
      const exact = s.articleNumber
        ? await prisma.legalCorpus.findFirst({
            where: {
              lawName: s.lawName,
              articleNumber: s.articleNumber,
            },
            select: { id: true },
          })
        : null;
      if (exact) {
        ids.add(exact.id);
        continue;
      }
      // Fall back to lawName-only match.
      const byName = await prisma.legalCorpus.findFirst({
        where: {
          OR: [
            { lawName: s.lawName },
            { lawNameEn: s.lawName },
          ],
        },
        select: { id: true },
      });
      if (byName) ids.add(byName.id);
    } catch {
      // Non-fatal: skip unresolvable citations.
    }
  }
  return Array.from(ids);
}

/**
 * Save an analysis row + the related User + Document rows.
 *
 * Uses Prisma only. Vercel serverless can reach Neon Postgres over TCP via
 * Prisma's pooled connection string, so no REST shim is needed.
 *
 * The write is wrapped in a transaction so the Document + Analysis rows
 * are committed atomically (no orphan documents if the analysis insert
 * fails, and no orphan analyses if the document upsert fails).
 */
export async function saveAnalysisWithUser(
  analysis: Analysis,
  userHint: { userId?: string | null; demoPhone?: string },
  contentExcerpt: string,
  fileUrl: string | null = null, // now an internal Vercel Blob pathname, NOT a public URL
): Promise<SaveResult> {
  // 1) Resolve a real user id.
  let realUserId = userHint.userId ?? null;
  const isCuid = realUserId && /^[a-z0-9]{20,30}$/i.test(realUserId);

  if (!isCuid) {
    try {
      const demo = await prisma.user.upsert({
        where: { phone: userHint.demoPhone ?? "+971591234567" },
        update: {},
        create: {
          phone: userHint.demoPhone ?? "+971591234567",
          name: "سامي العلي",
          role: "CITIZEN",
          isVerified: true,
        },
      });
      realUserId = demo.id;
    } catch (e) {
      return {
        ok: false,
        reason: `user upsert failed: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
  }

  if (!realUserId) {
    return { ok: false, reason: "could not resolve user" };
  }

  // 2) Resolve free-text citations to LegalCorpus.id FKs (Decision C-8).
  const sourceIds = await resolveSourceIds(analysis.sources);

  // 3) Atomic Document + Analysis write.
  try {
    await prisma.$transaction([
      prisma.document.upsert({
        where: { id: analysis.documentId },
        update: {},
        create: {
          id: analysis.documentId,
          userId: realUserId,
          // `fileUrl` is now the internal Vercel Blob pathname (or "" if no
          // file was uploaded). NEVER a public URL.
          fileUrl: fileUrl ?? "",
          fileType: "pdf",
          title: analysis.documentTitle,
          documentType: analysis.documentType,
          status: "REVIEWED",
          contentExcerpt: (contentExcerpt ?? "").slice(0, 500),
        },
      }),
      prisma.analysis.create({
        data: {
          id: analysis.id,
          documentId: analysis.documentId,
          userId: realUserId,
          documentType: analysis.documentType,
          documentTitle: analysis.documentTitle,
          summary: analysis.summary,
          rights: analysis.rights,
          obligations: analysis.obligations,
          risks: analysis.risks,
          lawyerScore: analysis.lawyerScore,
          lawyerReason: analysis.lawyerReason,
          nextSteps: JSON.parse(JSON.stringify(analysis.nextSteps)),
          sources: JSON.parse(JSON.stringify(analysis.sources)),
          sourceIds,
          plan: analysis.plan ?? "free",
          confidenceScore: analysis.confidenceScore,
          reviewStatus: analysis.reviewStatus,
          rawResponse: { provider: "gemini" },
        },
      }),
    ]);
    return { ok: true, source: "prisma" };
  } catch (e: unknown) {
    const reason = e instanceof Error ? e.message : "unknown prisma error";
    const code = e instanceof Error && "code" in e ? (e as { code?: string }).code : undefined;
    return { ok: false, reason, code };
  }
}

/**
 * Update an analysis row that was already created by
 * `consumeAnalysisEntitlement()` (which inserts a PENDING placeholder so
 * the row counts against the user's quota atomically — see audit C5).
 *
 * After the LLM generates the analysis content, this function fills in the
 * real fields: summary, rights, obligations, risks, sources, etc., and
 * marks reviewStatus as the value supplied (typically "READY").
 *
 * The Document row is created in the same transaction. The User row is
 * resolved from `userHint` (same logic as saveAnalysisWithUser).
 */
export async function updateAnalysisWithUser(
  analysis: Analysis,
  userHint: { userId?: string | null; demoPhone?: string },
  contentExcerpt: string,
  fileUrl: string | null = null,
): Promise<SaveResult> {
  // 1) Resolve a real user id (mirrors saveAnalysisWithUser).
  let realUserId = userHint.userId ?? null;
  const isCuid = realUserId && /^[a-z0-9]{20,30}$/i.test(realUserId);

  if (!isCuid) {
    try {
      const demo = await prisma.user.upsert({
        where: { phone: userHint.demoPhone ?? "+971591234567" },
        update: {},
        create: {
          phone: userHint.demoPhone ?? "+971591234567",
          name: "سامي العلي",
          role: "CITIZEN",
          isVerified: true,
        },
      });
      realUserId = demo.id;
    } catch (e) {
      return {
        ok: false,
        reason: `user upsert failed: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
  }

  if (!realUserId) {
    return { ok: false, reason: "could not resolve user" };
  }

  // 2) Resolve free-text citations to LegalCorpus.id FKs.
  const sourceIds = await resolveSourceIds(analysis.sources);

  // 3) Atomic Document upsert + Analysis update.
  // The Analysis row was created by consumeAnalysisEntitlement with
  // reviewStatus="PENDING" — we update it with the real content.
  // If the row was somehow deleted (race with admin), P2025 fires and we
  // return ok:false so the route can handle it.
  try {
    await prisma.$transaction([
      prisma.document.upsert({
        where: { id: analysis.documentId },
        update: {},
        create: {
          id: analysis.documentId,
          userId: realUserId,
          fileUrl: fileUrl ?? "",
          fileType: "pdf",
          title: analysis.documentTitle,
          documentType: analysis.documentType,
          status: "REVIEWED",
          contentExcerpt: (contentExcerpt ?? "").slice(0, 500),
        },
      }),
      prisma.analysis.update({
        where: { id: analysis.id },
        data: {
          documentId: analysis.documentId,
          userId: realUserId,
          documentType: analysis.documentType,
          documentTitle: analysis.documentTitle,
          summary: analysis.summary,
          rights: analysis.rights,
          obligations: analysis.obligations,
          risks: analysis.risks,
          lawyerScore: analysis.lawyerScore,
          lawyerReason: analysis.lawyerReason,
          nextSteps: JSON.parse(JSON.stringify(analysis.nextSteps)),
          sources: JSON.parse(JSON.stringify(analysis.sources)),
          sourceIds,
          plan: analysis.plan ?? "free",
          confidenceScore: analysis.confidenceScore,
          reviewStatus: analysis.reviewStatus,
          rawResponse: { provider: "gemini" },
        },
      }),
    ]);
    return { ok: true, source: "prisma" };
  } catch (e: unknown) {
    const reason = e instanceof Error ? e.message : "unknown prisma error";
    const code = e instanceof Error && "code" in e ? (e as { code?: string }).code : undefined;
    return { ok: false, reason, code };
  }
}
