import { withSentryConfig } from "@sentry/nextjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Legal-agreement PDFs are generated server-side from an embedded Arabic
  // font file (assets/legal-fonts). Trace it into the API functions that
  // render/send/sign contracts so Vercel includes it in the bundle.
  outputFileTracingIncludes: {
    "/api/**": ["./assets/legal-fonts/*"],
  },
  // Trailing slash consistency: NO trailing slashes on URLs.
  // Vercel's default is `false`, but we set it explicitly so future Next
  // upgrades don't silently change behaviour. This + the redirect below
  // ensures Google sees one canonical URL per page (no /foo and /foo/
  // duplicated in the index).
  trailingSlash: false,
  // Pin the Node engine so Vercel build doesn't silently drift below Next 15's
  // minimum requirement (Node 18.18+).
  // (engines field in package.json enforces the same for local dev.)
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      // Allow avatars + document previews served from Vercel Blob (private
      // buckets issue signed URLs under *.blob.vercel-storage.com).
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
  async redirects() {
    return [
      // www → non-www permanent redirect (301).
      // This is defense-in-depth — Vercel's domain-level redirect (configured
      // via the Vercel dashboard / API) handles this at the edge before the
      // request reaches the Next.js function. This next.config redirect fires
      // only if the Vercel edge redirect is bypassed (e.g. self-hosted, or
      // a proxy preserves the Host header).
      //
      // PREREQUISITE: the user must add a DNS CNAME record:
      //   www.uae.wakeelypro.com → cname.vercel-dns.com
      // Once DNS resolves, Vercel auto-issues the SSL cert + 308-redirects
      // www→non-www at the edge. This next.config rule is the safety net.
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.uae.wakeelypro.com" }],
        destination: "https://uae.wakeelypro.com/:path*",
        permanent: true,
      },
      // Phase 2 (User Legal Command Center): migrated the 3 user-scoped pages
      // from /dashboard/* to /app/*. The old /dashboard/* URLs now 308-redirect
      // (permanent) to their new home so existing bookmarks + deep links keep
      // working. /dashboard itself redirects to /app (the new home).
      //
      // NOTE: /dashboard/lawyer/* is legacy (superseded by /attorney/*) — we
      // redirect it to /attorney separately. The /dashboard/messages/[id] etc.
      // keep their [id] via the :path* matcher.
      { source: "/dashboard/messages/:path*", destination: "/app/messages/:path*", permanent: true },
      { source: "/dashboard/notifications/:path*", destination: "/app/notifications/:path*", permanent: true },
      { source: "/dashboard/contracts/:path*", destination: "/app/contracts/:path*", permanent: true },
      { source: "/dashboard/messages", destination: "/app/messages", permanent: true },
      { source: "/dashboard/notifications", destination: "/app/notifications", permanent: true },
      { source: "/dashboard/contracts", destination: "/app/contracts", permanent: true },
      // /dashboard itself → /app (the new user home).
      // Keep /dashboard/lawyer working (legacy review queue) by matching it
      // BEFORE the catch-all. The :path* matcher is greedy, so we list it first.
      { source: "/dashboard/lawyer/:path*", destination: "/attorney", permanent: true },
      { source: "/dashboard", destination: "/app", permanent: true },
    ];
  },
  async headers() {
    // In production: drop 'unsafe-eval' (required by pdf.js / Next.js dev HMR
    // but broadens XSS surface in prod). Keep 'unsafe-inline' for now —
    // proper fix is per-route nonces, which is a larger refactor.
    const isProd = process.env.NODE_ENV === "production";
    const scriptSrc = [
      "'self'",
      "'unsafe-inline'",
      ...(isProd ? [] : ["'unsafe-eval'"]),
    ].join(" ");

    // connect-src: Gemini AI, Sentry, PostHog, Resend (server-side only, but
    // the Next devtools may probe), Vercel Blob signed URLs (for client-side
    // <img> / fetch of private blobs).
    const connectSrc = [
      "'self'",
      "https://generativelanguage.googleapis.com",
      "wss://generativelanguage.googleapis.com",
      "https://*.sentry.io",
      "https://us.i.posthog.com",
      "https://eu.i.posthog.com",
      "https://*.public.blob.vercel-storage.com",
    ].join(" ");

    const csp = [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      `connect-src ${connectSrc}`,
      // media-src blob: — cloud-voice replies are fetched from our own API and
      // played back via blob: URLs (URL.createObjectURL). Without this the
      // audio element is silently blocked by CSP.
      "media-src 'self' blob:",
      "worker-src 'self' blob:",
      // F11: plugins are dead — forbid <object>/<embed>/<applet> outright.
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      // Report CSP violations to a dedicated endpoint so we can detect XSS
      // attempts and policy drift in production.
      ...(isProd ? ["report-uri /api/csp-report"] : []),
    ].join("; ");

    return [
      {
        source: "/_next/static/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // Cross-Origin-Opener-Policy + Cross-Origin-Embedder-Policy —
          // tab-nabbing defense + enables SharedArrayBuffer for pdf.js worker.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Permissions-Policy: microphone=(self) — the site's OWN pages must
          // be allowed to ask for the mic (speech input + voice recording).
          // "microphone=()" (the previous value) DISABLED the microphone for
          // the whole site — the browser never even showed a permission
          // prompt, which is why voice input appeared dead on the live site.
          // Camera stays fully disabled (unused).
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
};

export default process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(nextConfig, {
      // Don't upload source maps in this dev setup; can be enabled later
      // once the Sentry project has an auth token.
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      silent: !process.env.CI,
      widenClientFileUpload: true,
      hideSourceMaps: true,
      disableLogger: true,
    })
  : nextConfig;
