import { prisma } from "@/lib/db";
import { SITE_URL } from "@/lib/site-url";

/**
 * Complete index of public, moderated Q&A URLs for AI agents and crawlers.
 * Titles only - no private user data, no auth-gated content.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  let lines: string[] = [];
  try {
    const rows = await prisma.legalQuestion.findMany({
      where: { visibility: "public_q", moderationStatus: "ok" },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { slug: true, title: true },
    });
    lines = rows.map((q) => `- [${q.title}](${SITE_URL}/questions/${q.slug})`);
  } catch {
    // Never fail agent discovery on a transient DB issue.
  }

  const body = `# WakeelyPro UAE - Full Public Q&A Index

> Arabic-first UAE legal Q&A grounded in official legislation with article-level citations. Informational only; not legal advice. Official Arabic text prevails.

${SITE_URL}

## Public Q&A (${lines.length})
${lines.join("\n")}

## Other public resources
- ${SITE_URL}/questions
- ${SITE_URL}/api/public/questions
- ${SITE_URL}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "X-Robots-Tag": "index, follow",
    },
  });
}
