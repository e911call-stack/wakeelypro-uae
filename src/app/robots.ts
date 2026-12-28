import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

/**
 * robots.txt — controls crawler access.
 *
 * ALLOW: all public marketing + legal content routes.
 * DISALLOW: every authenticated or user-specific route.
 *
 * The disallow list is intentionally comprehensive — anything that contains
 * user data, requires login, or is an API route is blocked. This prevents
 * search engines from indexing:
 *   - Private legal documents / case files
 *   - User names, phone numbers, emails
 *   - Lawyer–client communications
 *   - Internal API responses
 *   - Admin / attorney / user dashboards
 *
 * Note: /lawyers (the public directory) IS indexable. /lawyers?* (filtered
 * URLs) are blocked to prevent crawl budget waste on filter permutations.
 * /attorney (the attorney workspace shell) is blocked entirely.
 */
const DISALLOW = [
  // API (the public read-only Q&A feed is allowlisted by longer-path match)
  "/api/",
  // Admin + Attorney + User dashboards (all auth-gated)
  "/admin/",
  "/attorney/",
  "/app/",
  "/dashboard/",
  "/lawyer/",
  // User-specific data routes (auth-gated, contain private legal info)
  "/matters/",
  "/consultations/",
  "/appointments/",
  // Filter-permutation crawl budget waste
  "/lawyers?*",
];

const AI_USER_AGENTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "anthropic-ai",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/llms.txt", "/llms-full.txt", "/api/public/questions"],
        disallow: DISALLOW,
      },
      ...AI_USER_AGENTS.map((userAgent) => ({
        userAgent,
        allow: ["/questions", "/llms.txt", "/llms-full.txt", "/api/public/questions"],
        disallow: DISALLOW,
      })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
