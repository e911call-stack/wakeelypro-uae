/**
 * Canonical site URL. Used for:
 *   - `metadataBase: new URL(SITE_URL)` in src/app/layout.tsx
 *   - sitemap.ts, robots.ts, OG tags, magic-link redirect URLs
 *
 * Resolution order:
 *   1. NEXT_PUBLIC_SITE_URL env var (if it's a non-empty, valid URL).
 *   2. Hardcoded production default (https://wakeelypro.ae).
 *
 * IMPORTANT: we intentionally use `||` (not `??`) so that an empty-string
 * env var (which Vercel exposes when a var exists but is unset) ALSO falls
 * back to the default. Using `??` would have left an empty string in place,
 * which then broke `new URL(SITE_URL)` during `next build`'s page-data
 * collection step. See commit history for the build-failure reproduction.
 *
 * Also: strip a trailing slash so URLs composed as `${SITE_URL}/path`
 * don't end up as `https://x.com//path`.
 */
function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL;
  if (raw && raw.trim().length > 0) {
    return raw.trim().replace(/\/$/, "");
  }
  // Build-time fallback — picked up when the env var isn't set yet (e.g. the
  // first deploy before the operator has filled in NEXT_PUBLIC_SITE_URL).
  return "https://uae.wakeelypro.com";
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "WakeelyPro";
