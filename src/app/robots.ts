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
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          // API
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
          // /intake is a PUBLIC conversion page (has title, description, canonical,
          // and server-rendered content). It's in the sitemap and indexable.
          // Filter-permutation crawl budget waste
          "/lawyers?*",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
