/**
 * Same-origin redirect validation (audit H3 / L9).
 *
 * Login, register and 2FA pages navigate to a `?redirect=` / `?callbackUrl=`
 * value after authentication. `router.push()` accepts absolute URLs, so an
 * unvalidated value is an open redirect usable for credential phishing
 * (`/auth/login?redirect=https://evil.example`).
 *
 * A prefix allowlist is deliberately NOT used: it silently breaks valid
 * destinations (`/lawyer/...`, `/services/...`) and rots as routes are added.
 * Instead we accept only values that resolve to the SAME origin as a throwaway
 * base URL, which rejects `https://…`, `//host`, `/\host`, `javascript:` and
 * anything containing control characters or backslashes.
 */
const BASE = "http://redirect-check.invalid";

export function safeRedirectPath(
  raw: string | null | undefined,
  fallback: string | null = null,
): string | null {
  if (typeof raw !== "string") return fallback;
  const value = raw.trim();
  if (value.length === 0 || value.length > 2048) return fallback;
  // Must be an absolute PATH. Rejects "https://…", "javascript:…", "foo".
  if (!value.startsWith("/")) return fallback;
  // "//host" and "/\host" are protocol-relative in browsers.
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  // Backslashes and control chars are normalised inconsistently by browsers.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    // Never bounce back into the auth pages (redirect loops).
    if (url.pathname.startsWith("/auth/")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
