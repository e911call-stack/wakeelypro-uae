// For Sentry to work on the client (browser) side, the SDK needs to be
// imported and initialised from a "use client" entry point. We use a
// minimal shim so the SDK is only initialised when the DSN is present.
"use client";
import * as Sentry from "@sentry/nextjs";
import posthog from "posthog-js";
import { redactAnalyticsUrl, sanitizeAnalyticsProperties } from "@/lib/analytics-url";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn && typeof window !== "undefined") {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: 0,
    environment: process.env.NODE_ENV,
    // Audit fix (§5.11): strip query strings (can carry tokens/emails) from
    // reported URLs client-side, matching the server-side PII posture.
    beforeSend(event) {
      // Also redact signing-link paths (/sign/<token>, /api/esign/<token>).
      const scrub = (u?: string) => (u ? redactAnalyticsUrl(u.split("?")[0]) : u);
      if (event.request?.url) event.request.url = scrub(event.request.url);
      if (event.transaction) event.transaction = redactAnalyticsUrl(event.transaction.split("?")[0]);
      for (const v of event.exception?.values ?? []) {
        if (v.stacktrace?.frames) {
          for (const f of v.stacktrace.frames) f.filename = scrub(f.filename);
        }
      }
      return event;
    },
  });
}

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

if (posthogKey && typeof window !== "undefined") {
  posthog.init(posthogKey, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    capture_pageview: false,
    person_profiles: "identified_only",
    // Signing links carry a bearer token in the path; scrub it from every
    // event (pageviews, autocapture, referrers) before it is sent.
    sanitize_properties: (properties) => sanitizeAnalyticsProperties(properties),
  });
}

export {};
