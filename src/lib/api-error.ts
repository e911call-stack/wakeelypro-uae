import "server-only";
import { NextResponse } from "next/server";

/**
 * Generate a unique request ID for error correlation.
 * In production with Sentry, this would be the Sentry event ID.
 */
function requestId(): string {
  return `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Detect Next.js control-flow pseudo-errors.
 *
 * `redirect()` and `notFound()` from `next/navigation` work by throwing special
 * sentinel errors (`NEXT_REDIRECT`, `NEXT_NOT_FOUND`) that the Next.js framework
 * catches at the route boundary to turn into actual HTTP redirects/404s.
 *
 * If an API route's try/catch swallows these and converts them to a 500
 * (which is what `handleApiError` did previously), the redirect never happens
 * and the client sees an opaque `internal_error` instead of being sent to
 * `/auth/login?reason=session_stale`, etc. This is the root cause behind
 * several "lawyer dashboard shows Error + internal_error" reports: the
 * lawyer's session had been bumped/revoked, `requireFreshRole` called
 * `redirect()`, the API route caught `NEXT_REDIRECT` and returned 500.
 *
 * Routes that catch broadly must re-throw these so the framework can act on
 * them. Use `isNextControlFlowError()` to detect them, or simply call
 * `rethrowNextControlFlowErrors(e)`.
 */
export function isNextControlFlowError(e: unknown): boolean {
  return (
    e instanceof Error &&
    (e.message === "NEXT_REDIRECT" ||
      e.message === "NEXT_NOT_FOUND" ||
      e.message === "NEXT_HTTP_ERROR_FALLBACK_ENFORCE_FORCED_DYNAMIC")
  );
}

/**
 * Re-throw Next.js control-flow pseudo-errors so the framework can turn
 * them into actual redirects / 404s. Returns true if re-thrown.
 */
export function rethrowNextControlFlowErrors(e: unknown): boolean {
  if (isNextControlFlowError(e)) {
    throw e;
  }
  return false;
}

/**
 * Sentry capture — fire-and-forget. We don't await because handleApiError
 * is called from `return handleApiError(...)` in catch blocks across ~70
 * routes; awaiting would require changing every call site to `return await`.
 * Sentry's captureException is itself fire-and-forget (it queues to a buffer).
 */
function captureInSentry(e: unknown, context: string, id: string): void {
  try {
    // Skip Next.js control-flow pseudo-errors.
    if (isNextControlFlowError(e)) {
      return;
    }
    // Dynamic import — keeps the SDK out of the hot path when there's no error,
    // and lets this module load even if @sentry/nextjs isn't installed.
    void import("@sentry/nextjs")
      .then((Sentry) => {
        Sentry.captureException(e, { tags: { context, requestId: id } });
      })
      .catch(() => {
        // Sentry SDK not installed — ignore.
      });
  } catch {
    // Never let Sentry capture itself throw.
  }
}

/**
 * Log an error with full context and return a client-safe 500 response.
 * - The actual error + stack is logged server-side only.
 * - A `requestId` is returned to the client for support correlation.
 * - No internal details are leaked to the client.
 * - The error is forwarded to Sentry (previously every route's `try/catch`
 *   swallowed the exception, so Sentry never received API runtime errors).
 *
 * Sync (not async) so the 91 existing `return handleApiError(...)` call sites
 * across the codebase continue to work without modification.
 *
 * IMPORTANT: Next.js control-flow pseudo-errors (`NEXT_REDIRECT`,
 * `NEXT_NOT_FOUND`) are re-thrown, not converted to 500. This lets
 * `requireFreshRole`'s `redirect("/auth/login?reason=session_stale")`
 * actually take effect when called from inside an API route's try/catch.
 * Without this, a stale-but-still-decoded JWT would render the lawyer
 * dashboard client-side, then every API call would return 500 with
 * `internal_error` — exactly the bug users were reporting.
 */
export function handleApiError(
  context: string,
  e: unknown,
  options?: { status?: number },
): NextResponse {
  // Re-throw Next.js control-flow errors so redirects/404s actually happen.
  // (See docstring above for why.)
  if (isNextControlFlowError(e)) {
    throw e;
  }

  const id = requestId();
  const message = e instanceof Error ? e.message : String(e);
  const stack = e instanceof Error ? e.stack : undefined;

  console.error(`[${context}] ${id}:`, message, stack ?? "");

  // Forward to Sentry — previously swallowed by the catch in every route.
  captureInSentry(e, context, id);

  // In non-production builds, surface the actual error message + code so the
  // developer can see WHY a request failed without digging through server
  // logs. In production we keep the response opaque (just `requestId`) so we
  // don't leak internals to attackers.
  const isDev = process.env.NODE_ENV !== "production";
  const prismaCode =
    e instanceof Error && "code" in e ? (e as { code?: string }).code : undefined;

  return NextResponse.json(
    isDev
      ? {
          error: "internal_error",
          requestId: id,
          context,
          message,
          ...(prismaCode ? { code: prismaCode } : {}),
        }
      : { error: "internal_error", requestId: id },
    { status: options?.status ?? 500 },
  );
}
