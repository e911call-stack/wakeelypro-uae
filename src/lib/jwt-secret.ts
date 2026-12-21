// src/lib/jwt-secret.ts
// F5: single shared JWT-secret resolution for BOTH src/lib/auth.ts (Node
// runtime) and src/middleware.ts (Edge runtime).
//
// Why this exists: middleware previously "blocked" production when JWT_SECRET
// was missing by verifying tokens against a hardcoded literal string that is
// IN THE PUBLIC REPO. Anyone could mint a role:"ADMIN" token with that
// literal and pass the middleware's /admin role gate. Resolution is now
// centralized and, in that state, the middleware NEVER verifies a token —
// every protected route redirects to /maintenance instead.
//
// Edge-runtime note: this file must NOT import "server-only" (unavailable in
// middleware) and must not use Node-only APIs. `process.env` is inlined by
// the Next.js compiler for Edge bundles.

export type JwtSecretResolution =
  | { status: "ok"; secret: Uint8Array }
  /** `next build` phase — runtime env vars are not yet present. */
  | { status: "build_placeholder"; secret: Uint8Array }
  /** Dev only: NODE_ENV === "development" AND VERCEL_ENV unset. */
  | { status: "dev_fallback"; secret: Uint8Array }
  /** Production without a valid secret. Callers MUST NOT verify tokens. */
  | { status: "production_blocked"; secret: null };

const BUILD_PLACEHOLDER = "build-time-placeholder-never-used-at-runtime-32ch!";
const DEV_FALLBACK = "dev-only-insecure-do-not-use-in-prod-32ch!";

function encode(v: string): Uint8Array {
  return new TextEncoder().encode(v);
}

export function resolveJwtSecret(): JwtSecretResolution {
  const raw = process.env.JWT_SECRET;
  if (raw && raw.length >= 32) {
    return { status: "ok", secret: encode(raw) };
  }

  // During `next build`, NEXT_PHASE is set but runtime env vars are not
  // exposed. Return a placeholder so page-data collection doesn't crash.
  if (process.env.NEXT_PHASE) {
    return { status: "build_placeholder", secret: encode(BUILD_PLACEHOLDER) };
  }

  // Production with a missing/short secret is a hard block. The old code
  // verified against a public literal here — that is exactly what this
  // refactor removes. No token is ever verified in this state.
  if (process.env.NODE_ENV === "production") {
    console.error(
      "[jwt-secret] JWT_SECRET is missing or shorter than 32 characters in production. " +
      "Protected routes will redirect to /maintenance and NO token will be verified. " +
      "Set a strong secret to restore service.",
    );
    return { status: "production_blocked", secret: null };
  }

  // Dev fallback — ONLY for local development (NODE_ENV === "development"),
  // and never on Vercel (VERCEL_ENV is set on all Vercel builds, including
  // preview deployments, where "dev-ish" misconfigurations must not leak a
  // usable fallback).
  if (
    process.env.NODE_ENV === "development" &&
    process.env.VERCEL_ENV === undefined
  ) {
    console.warn(
      "[jwt-secret] JWT_SECRET not set — using insecure dev-only fallback. " +
      "NEVER ship this to production.",
    );
    return { status: "dev_fallback", secret: encode(DEV_FALLBACK) };
  }

  // Any other non-development environment (e.g. `next start` production-mode
  // self-hosting, Vercel preview/test) without a valid secret: hard block,
  // same as production. No public-literal fallback exists any more.
  console.error(
    "[jwt-secret] JWT_SECRET missing/short in a non-development environment — blocking.",
  );
  return { status: "production_blocked", secret: null };
}
