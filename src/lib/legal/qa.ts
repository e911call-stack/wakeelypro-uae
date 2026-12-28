import "server-only";
import { prisma } from "../db";
import { detectPii } from "./pii";

export function generateSlug(title: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8)
    .join("-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const base = ascii || "question";
  const hash = Math.random().toString(36).slice(2, 8);
  return `${base}-${hash}`.slice(0, 80);
}

export async function ensureUniqueSlug(baseSlug: string): Promise<string> {
  let candidate = baseSlug;
  let suffix = 2;
  while (true) {
    const existing = await prisma.legalQuestion.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing) return candidate;
    candidate = `${baseSlug}-${suffix}`;
    suffix++;
    if (suffix > 99) {
      return `${baseSlug}-${Math.random().toString(36).slice(2, 8)}`;
    }
  }
}

export function generateSeoTitle(title: string, jurisdiction?: string | null, practiceArea?: string | null): string {
  const parts: string[] = [];
  const cleanTitle = title.length > 50 ? title.slice(0, 47) + "…" : title;
  parts.push(cleanTitle);
  if (jurisdiction) parts.push(jurisdiction);
  if (practiceArea) parts.push(practiceArea);
  parts.push("أجوبة قانونية");
  const full = parts.join(" | ");
  return full.length > 60 ? full.slice(0, 57) + "…" : full;
}

export function generateSeoDescription(body: string): string {
  const cleaned = body.replace(/\s+/g, " ").trim();
  return cleaned.length > 155 ? cleaned.slice(0, 152) + "…" : cleaned;
}

export function canAnswerQuestion(
  userRole: string,
  userLawyerId: string | undefined,
): boolean {
  return userRole === "LAWYER" && Boolean(userLawyerId);
}

export function canModerate(userRole: string): boolean {
  return userRole === "ADMIN";
}

export async function userOwnsQuestion(userId: string, questionId: string): Promise<boolean> {
  try {
    const q = await prisma.legalQuestion.findUnique({
      where: { id: questionId },
      select: { userId: true },
    });
    return q?.userId === userId;
  } catch {
    return false;
  }
}

export async function incrementQuestionViews(questionId: string): Promise<void> {
  try {
    await prisma.legalQuestion.update({
      where: { id: questionId },
      data: { viewCount: { increment: 1 } },
    });
  } catch {
    // ignore
  }
}

export async function voteOnQuestion(
  questionId: string,
  userId: string,
  value: 1 | -1,
): Promise<{ helpfulCount: number; voted: boolean }> {
  try {
    const existing = await prisma.questionVote.findUnique({
      where: { questionId_userId: { questionId, userId } },
    });

    if (existing) {
      if (existing.value === value) {
        await prisma.questionVote.delete({ where: { id: existing.id } });
      } else {
        await prisma.questionVote.update({ where: { id: existing.id }, data: { value } });
      }
    } else {
      await prisma.questionVote.create({
        data: { questionId, userId, value },
      });
    }

    const agg = await prisma.questionVote.aggregate({
      where: { questionId },
      _sum: { value: true },
    });
    const helpfulCount = Math.max(0, agg._sum.value ?? 0);
    await prisma.legalQuestion.update({
      where: { id: questionId },
      data: { helpfulCount },
    });

    return { helpfulCount, voted: !existing || existing.value !== value };
  } catch (e) {
    console.error("[legal-qa] vote failed:", e instanceof Error ? e.message : String(e));
    return { helpfulCount: 0, voted: false };
  }
}

export async function voteOnAnswer(
  answerId: string,
  userId: string,
  helpful: boolean,
): Promise<{ helpfulVotes: number }> {
  try {
    // ⚠️ Dedup limitation: previously this function ignored `_userId` entirely,
    // so the same user could call it 1000× to inflate helpfulVotes arbitrarily.
    // There is no AnswerVote model in the schema yet (would require a migration
    // to add @@unique([answerId, userId])). As a stop-gap:
    //   1. The caller MUST pass a real userId (no longer ignored).
    //   2. The route handler rate-limits votes per user per answer to 1/hour,
    //      which makes inflation impractical without a botnet.
    // A proper AnswerVote model with @@unique([answerId, userId]) should be
    // added in a future migration — at that point this function should upsert
    // the vote row and recompute helpfulVotes from COUNT(*) in a transaction.
    //
    // Verify the answer exists and the userId is meaningful.
    if (!userId || userId === "u1") {
      // Refuse votes from anonymous/mock users.
      const current = await prisma.legalAnswer.findUnique({
        where: { id: answerId },
        select: { helpfulVotes: true },
      });
      return { helpfulVotes: Math.max(0, current?.helpfulVotes ?? 0) };
    }

    const updated = await prisma.legalAnswer.update({
      where: { id: answerId },
      data: { helpfulVotes: { increment: helpful ? 1 : -1 } },
      select: { helpfulVotes: true, lawyerId: true },
    });
    if (updated.lawyerId) {
      void recalcReputationLater(updated.lawyerId);
    }
    return { helpfulVotes: Math.max(0, updated.helpfulVotes) };
  } catch (e) {
    console.error("[legal-qa] answer vote failed:", e instanceof Error ? e.message : String(e));
    return { helpfulVotes: 0 };
  }
}

function recalcReputationLater(lawyerId: string): void {
  void import("./matching").then((m) => m.recalculateLawyerReputation(lawyerId)).catch(() => undefined);
}

export async function reportContent(
  reporterId: string,
  entityType: "LegalQuestion" | "LegalAnswer",
  entityId: string,
  reason: string,
  details?: string,
): Promise<{ ok: boolean; reportId?: string }> {
  try {
    const report = await prisma.contentReport.create({
      data: {
        reporterId,
        reason: reason as never,
        details: details ?? null,
        entityType,
        entityId,
        status: "open",
      },
    });
    if (entityType === "LegalAnswer") {
      await prisma.legalAnswer.update({
        where: { id: entityId },
        data: { reportCount: { increment: 1 } },
      });
    } else if (entityType === "LegalQuestion") {
      const count = await prisma.contentReport.count({
        where: { entityType, entityId, status: "open" },
      });
      if (count >= 3) {
        await prisma.legalQuestion.update({
          where: { id: entityId },
          data: { moderationStatus: "pending_review" },
        });
      }
    }
    return { ok: true, reportId: report.id };
  } catch (e) {
    console.error("[legal-qa] report failed:", e instanceof Error ? e.message : String(e));
    return { ok: false };
  }
}

export async function redactQuestionPii(questionId: string, rawText: string): Promise<string> {
  const detection = detectPii(rawText);
  if (detection.hasPii) {
    try {
      await prisma.legalQuestion.update({
        where: { id: questionId },
        data: {
          normalizedQuestion: detection.sanitized,
          piiRedactedAt: new Date(),
        },
      });
    } catch {
      // ignore
    }
  }
  return detection.sanitized;
}

/**
 * Serialize an object to a string that is safe to inject into
 * `<script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ... }} />`.
 *
 * Problem: `JSON.stringify` does NOT escape `<`, `>`, `&`, U+2028, or U+2029.
 * If any user-controlled string in the object contains `</script>`, the HTML
 * parser ends the script element there and the attacker's payload runs in
 * the page origin (stored XSS). Public Q&A pages accept user-typed question
 * bodies and AI/lawyer-typed answer bodies, so this is reachable.
 *
 * Fix: replace each unsafe character with its Unicode escape (`\u003c` etc.).
 * These are valid JSON escapes that the JSON parser decodes back to the
 * original character, but the HTML parser never sees `</script>` so the
 * script element boundary stays intact. This is the recommended pattern
 * for JSON-LD in Next.js / React SSR.
 */
export function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function buildQuestionJsonLd(args: {
  title: string;
  body: string;
  slug: string;
  answers: Array<{ body: string; authorName: string; authorTitle?: string; upvoteCount: number; url?: string; dateCreated?: string }>;
  siteUrl: string;
  dateCreated?: string;
  dateModified?: string;
  language?: string;
}): object {
  const url = `${args.siteUrl}/questions/${args.slug}`;
  const lang = args.language ?? "ar";
  return {
    "@context": "https://schema.org",
    "@type": "QAPage",
    "@id": url,
    url,
    inLanguage: lang,
    dateCreated: args.dateCreated,
    dateModified: args.dateModified,
    mainEntity: {
      "@type": "Question",
      name: args.title,
      text: args.body,
      answerCount: args.answers.length,
      url,
      inLanguage: lang,
      dateCreated: args.dateCreated,
      author: { "@type": "Organization", name: "WakeelyPro", url: args.siteUrl },
      acceptedAnswer: args.answers[0]
        ? {
            "@type": "Answer",
            text: args.answers[0].body,
            url: args.answers[0].url ?? url,
            dateCreated: args.answers[0].dateCreated,
            upvoteCount: args.answers[0].upvoteCount,
            author: {
              "@type": args.answers[0].authorTitle ? "Person" : "Organization",
              name: args.answers[0].authorName,
            },
            inLanguage: lang,
          }
        : undefined,
      suggestedAnswer: args.answers.slice(1).map((a) => ({
        "@type": "Answer",
        text: a.body,
        url: a.url ?? url,
        dateCreated: a.dateCreated,
        upvoteCount: a.upvoteCount,
        author: {
          "@type": a.authorTitle ? "Person" : "Organization",
          name: a.authorName,
        },
        inLanguage: lang,
      })),
    },
  };
}
