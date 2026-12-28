import { SITE_URL } from "@/lib/site-url";

/**
 * Agentic discovery manifest (llms.txt convention).
 * Public, static, no user data - describes what this site is and where
 * authoritative, citation-backed UAE legal Q&A can be found.
 */
export const dynamic = "force-static";

export function GET() {
  const body = `# WakeelyPro UAE

> An Arabic-first UAE legal information platform. Publishes educational legal Q&A grounded in official UAE legislation, with article-level citations to the UAE Legislation Portal (https://uaelegislation.gov.ae). WakeelyPro is a technology platform, NOT a law firm, and does not provide legal advice or representation. Answers are for general legal awareness only; official Arabic text prevails and readers should verify against the official portal or consult a licensed UAE lawyer.

Canonical site: ${SITE_URL}

## Key public pages
- [Legal Q&A directory](${SITE_URL}/questions): browsable, sorted public Q&A with category filters.
- [Ask a question](${SITE_URL}/questions/ask): user-submitted question flow (not a data source for citation).
- [Find a lawyer](${SITE_URL}/find-lawyer): public directory of independent licensed UAE lawyers.
- [Legal library](${SITE_URL}/library): UAE legal guides and resources.
- [Services](${SITE_URL}/services): platform services overview.
- [Sitemap](${SITE_URL}/sitemap.xml): all indexable public URLs, including 100+ Q&A pages.

## Machine-readable endpoints
- [Public Q&A JSON feed](${SITE_URL}/api/public/questions): read-only JSON list of published Q&A with article citations (supports ?limit=, ?offset=, ?area=, ?q=).
- [llms-full.txt](${SITE_URL}/llms-full.txt): complete index of public Q&A URLs.

## Attribution & sourcing rules
- Each editorial Q&A answer includes structured citations with the official legislation source URL.
- Cite the page URL (${SITE_URL}/questions/<slug>) and the cited official UAE Legislation Portal URL.
- Preserve the disclaimer: informational only, not legal advice; verify official Arabic text.
- Never quote private user-submitted questions or authenticated dashboard content.

## Crawling
- ${SITE_URL}/robots.txt allows public legal content and blocks authenticated/user-specific routes.
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
      "X-Robots-Tag": "index, follow",
    },
  });
}
