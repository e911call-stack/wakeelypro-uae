import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

/**
 * CSP violation report endpoint.
 *
 * Browsers POST violations here when the Content-Security-Policy `report-uri`
 * directive is set. We log them so operators can detect XSS attempts and
 * policy drift in production. If Sentry is configured, the violations are
 * forwarded as Sentry messages.
 *
 * Returns 204 to satisfy the browser's report collector contract.
 */
export async function POST(req: Request) {
  try {
    // Public telemetry endpoint — IP rate-limited so it can't be flooded.
    const denied = await enforceRateLimit(req, { bucket: "csp-report", perMinute: 60, perHour: 600 });
    if (denied) return denied;

    const body = await req.json().catch(() => ({}));
    const report = body?.["csp-report"] ?? body;
    if (report && typeof report === "object") {
      console.warn("[csp] violation:", JSON.stringify(report));
      // Forward to Sentry as a low-severity message (fire-and-forget).
      void import("@sentry/nextjs")
        .then((Sentry) => {
          Sentry.captureMessage(`CSP violation: ${report["violated-directive"] ?? "unknown"}`, {
            level: "warning",
            tags: {
              "csp.directive": String(report["violated-directive"] ?? "unknown"),
              "csp.blockedUri": String(report["blocked-uri"] ?? "unknown"),
            },
            extra: { report },
          });
        })
        .catch(() => undefined);
    }
  } catch {
    // Never fail the report — that would cause the browser to retry.
  }
  return new NextResponse(null, { status: 204 });
}
