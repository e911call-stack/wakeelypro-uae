/**
 * Redacts bearer-style secrets from URLs before they leave the browser
 * (analytics, error reporting). Signing links look like /sign/<token> and
 * the matching API path /api/esign/<token>; the token is a credential, so
 * it must never reach a third-party service.
 *
 * Pure and dependency-free so it can run in the browser and in tests.
 */
const SECRET_PATH_PATTERNS: Array<[RegExp, string]> = [
  [/\/sign\/[^/?#]+/g, "/sign/[redacted]"],
  [/\/api\/esign\/[^/?#]+/g, "/api/esign/[redacted]"],
];

export function redactAnalyticsUrl(url: string): string {
  let out = url;
  for (const [pattern, replacement] of SECRET_PATH_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/** Property keys posthog-js fills with page URLs on every event. */
const URL_PROPERTY_KEYS = new Set(["$current_url", "$referrer", "$href", "$pathname", "$initial_current_url", "$initial_referrer"]);

export function sanitizeAnalyticsProperties<T extends Record<string, unknown>>(properties: T): T {
  const out: Record<string, unknown> = { ...properties };
  for (const key of Object.keys(out)) {
    const value = out[key];
    if (typeof value === "string" && (URL_PROPERTY_KEYS.has(key) || value.includes("/sign/") || value.includes("/api/esign/"))) {
      out[key] = redactAnalyticsUrl(value);
    }
  }
  return out as T;
}
