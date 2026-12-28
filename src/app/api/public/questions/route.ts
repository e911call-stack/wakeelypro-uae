import { prisma } from "@/lib/db";
import { SITE_URL } from "@/lib/site-url";
import { officialUrlFromValidationNotes } from "@/lib/legal/qa-editorial";

/**
 * Public, read-only Q&A feed for AI agents and answer engines.
 *
 * Public by necessity: exposes ONLY already-public, moderated legal Q&A content
 * and its official legislation citations (the same data rendered on
 * /questions/[slug]). No user data, internal state, counts, or error details
 * are returned.
 */
export const dynamic = "force-dynamic";

const MAX_LIMIT = 50;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(searchParams.get("limit")) || 20));
  const offset = Math.max(0, Number(searchParams.get("offset")) || 0);
  const q = searchParams.get("q")?.trim().slice(0, 120) || undefined;
  const area = searchParams.get("area")?.trim().slice(0, 80) || undefined;

  try {
    const rows = await prisma.legalQuestion.findMany({
      where: {
        visibility: "public_q",
        moderationStatus: { in: ["ok", "pending_review"] },
        ...(area ? { practiceArea: { slug: area } } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { normalizedQuestion: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      select: {
        slug: true,
        title: true,
        normalizedQuestion: true,
        language: true,
        createdAt: true,
        updatedAt: true,
        practiceArea: { select: { slug: true, nameAr: true, nameEn: true } },
        jurisdiction: { select: { code: true, nameAr: true, nameEn: true } },
        answers: {
          where: { moderationStatus: "ok", lawyerId: null },
          orderBy: { isAccepted: "desc" },
          take: 1,
          select: {
            body: true,
            answerType: true,
            createdAt: true,
            citations: {
              orderBy: { createdAt: "asc" },
              select: { proposition: true, excerpt: true, validationNotes: true },
            },
          },
        },
      },
    });

    const items = rows.map((r) => ({
      url: `${SITE_URL}/questions/${r.slug}`,
      slug: r.slug,
      title: r.title,
      question: r.normalizedQuestion,
      language: r.language,
      practiceArea: r.practiceArea,
      jurisdiction: r.jurisdiction,
      updatedAt: r.updatedAt.toISOString(),
      answers: r.answers.map((a) => ({
        body: a.body,
        type: a.answerType,
        createdAt: a.createdAt.toISOString(),
        citations: a.citations.map((c) => ({
          proposition: c.proposition,
          excerpt: c.excerpt,
          sourceUrl: officialUrlFromValidationNotes(c.validationNotes),
        })),
      })),
    }));

    return Response.json(
      {
        site: SITE_URL,
        notice: "Informational legal content only; not legal advice. Official Arabic text prevails.",
        items,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=60",
          "X-Robots-Tag": "index, follow",
        },
      },
    );
  } catch {
    return Response.json({ site: SITE_URL, items: [] }, { status: 200 });
  }
}
