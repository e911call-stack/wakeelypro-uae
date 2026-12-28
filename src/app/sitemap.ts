import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { SITE_URL } from "@/lib/site-url";
import { ARTICLES } from "@/lib/learn-data";

export const dynamic = "force-dynamic";

/**
 * Public sitemap — only genuinely indexable URLs.
 *
 * Excludes:
 *   - Authenticated routes (/app/*, /dashboard/*, /attorney/*, /admin/*)
 *   - API routes (/api/*)
 *   - User-specific data (analyses/[id], consultations/[id], matters/[id])
 *     — these are auth-gated and contain private legal info
 *   - /intake (dead route — was a leftover from the old design; /intake is the
 *     real AI analysis wizard)
 *
 * Includes:
 *   - Homepage
 *   - Public marketing pages (intake, find-lawyer, lawyers, pricing, etc.)
 *   - Public legal content (learn, easy-law, guides, services, procedures)
 *   - Public Q&A (questions list + individual public question slugs)
 *   - Legal pages (terms, privacy, disclaimer)
 *
 * Dynamic public question URLs are fetched from the DB (up to 500, moderated
 * public_q only). If the DB is unreachable, we still serve the static URLs.
 */
async function getPublicQuestionUrls(base: string): Promise<MetadataRoute.Sitemap> {
  try {
    const questions = await prisma.legalQuestion.findMany({
      where: { visibility: "public_q", moderationStatus: "ok" },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: { slug: true, updatedAt: true },
    });
    return questions.map((q) => ({
      url: `${base}/questions/${q.slug}`,
      lastModified: q.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_URL;
  const now = new Date();
  const staticUrls: MetadataRoute.Sitemap = [
    // Core
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/intake`, lastModified: now, changeFrequency: "monthly", priority: 0.95 },
    { url: `${base}/find-lawyer`, lastModified: now, changeFrequency: "weekly", priority: 0.95 },
    { url: `${base}/lawyers`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/pricing`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    // Legal content
    { url: `${base}/library`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/guides`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/learn`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/easy-law`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/expats`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/partners`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/services`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/contracts`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    ...ARTICLES.map((a) => ({
      url: `${base}/learn/${a.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.75,
    })),
    // Q&A
    { url: `${base}/questions`, lastModified: now, changeFrequency: "daily", priority: 0.95 },
    { url: `${base}/questions/ask`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    // Legal pages (low priority but indexable for trust signals)
    { url: `${base}/legal/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/legal/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/legal/disclaimer`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];

  const questionUrls = await getPublicQuestionUrls(base);
  return [...staticUrls, ...questionUrls];
}
