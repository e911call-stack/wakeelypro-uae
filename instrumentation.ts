import * as Sentry from "@sentry/nextjs";

// ---------- Environment variable validation ----------
// Runs at server startup (not during `next build`).
// Vercel's build step sets NODE_ENV=production but doesn't expose runtime secrets.
function validateEnv() {
  // Skip during build — Next.js sets NEXT_PHASE during static generation.
  // At runtime on Vercel, NEXT_PHASE is undefined.
  if (process.env.NEXT_PHASE) return;
  if (process.env.NODE_ENV !== "production") return;

  const requiredInProduction: Array<{ name: string; minLen?: number }> = [
    { name: "JWT_SECRET", minLen: 32 },
    { name: "DATABASE_URL" },
    { name: "DIRECT_URL" },
    // Distributed rate-limit is required in production — without Upstash,
    // rate limits are per serverless instance and attackers can effectively
    // multiply their budget by the number of concurrent instances Vercel
    // runs (often 10+ under load).
    { name: "UPSTASH_REDIS_REST_URL" },
    { name: "UPSTASH_REDIS_REST_TOKEN" },
    // Email provider — required so email-OTP actually delivers codes.
    // Either Resend OR SMTP must be configured (the email lib checks at runtime).
    // We don't enforce a specific one here to keep the env flexible.
  ];

  const missing: string[] = [];
  for (const v of requiredInProduction) {
    const val = process.env[v.name];
    if (!val || (v.minLen && val.length < v.minLen)) {
      missing.push(v.name);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `[startup] Missing or invalid production environment variables: ${missing.join(", ")}.
` +
      `Set these in your Vercel project settings → Environment Variables.`,
    );
  }

  // Optional but important — warn loudly
  const recommended = ["GEMINI_API_KEY", "NEXT_PUBLIC_SENTRY_DSN", "BLOB_READ_WRITE_TOKEN"];
  for (const name of recommended) {
    if (!process.env[name]) {
      console.warn(`[startup] ${name} is not set — some features will be degraded.`);
    }
  }

  // Email provider sanity check (warn-only — the actual fail happens in the
  // email lib when a request tries to send).
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasSmtp = Boolean(process.env.SMTP_HOST);
  if (!hasResend && !hasSmtp) {
    console.warn(
      "[startup] Neither RESEND_API_KEY nor SMTP_HOST is set — email OTP delivery will fail.",
    );
  }
}

try {
  validateEnv();
} catch (e) {
  // In instrumentation.ts, a thrown error will crash the server.
  // This is intentional for production — we want to fail fast.
  if (process.env.NODE_ENV === "production") throw e;
  console.warn("[startup] Env validation skipped in dev:", e instanceof Error ? e.message : e);
}

// ---------- Sentry ----------
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    environment: process.env.NODE_ENV,
    // Filter out noise
    ignoreErrors: [
      // User cancelled actions
      "AbortError",
      // ResizeObserver loop limit — harmless
      "ResizeObserver loop limit exceeded",
    ],
    beforeSend(event) {
      // Don't send events with no message and no exception
      if (!event.message && !event.exception) return null;
      return event;
    },
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
