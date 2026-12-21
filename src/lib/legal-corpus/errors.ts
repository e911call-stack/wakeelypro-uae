/**
 * Typed errors for the self-hosted UAE law tool layer.
 *
 * Every public adapter function returns a typed error (or null) instead of
 * throwing — so the Gemini tool-execution loop and API route can build a
 * stable JSON response even when the database is unreachable, a timeout
 * fires, or the caller supplies an invalid law/article reference.
 *
 * Design rules:
 *   - Errors are plain classes with a `kind` discriminator and `message`.
 *   - No user document text or personal content is ever embedded in an error.
 *   - Timeouts are bounded — see TOOL_TIMEOUT_MS in uae-law.ts.
 */

export type LegalToolErrorKind =
  | "invalid_input"
  | "not_found"
  | "timeout"
  | "database_unavailable"
  | "embedding_unavailable"
  | "rate_limited"
  | "internal";

export class LegalToolError extends Error {
  readonly kind: LegalToolErrorKind;
  readonly tool: string;
  readonly retryable: boolean;

  constructor(
    tool: string,
    kind: LegalToolErrorKind,
    message: string,
    opts: { retryable?: boolean; cause?: unknown } = {},
  ) {
    super(message);
    this.name = "LegalToolError";
    this.tool = tool;
    this.kind = kind;
    this.retryable = opts.retryable ?? false;
    if (opts.cause !== undefined) {
      // Avoid leaking sensitive cause payloads to clients.
      this.cause = opts.cause instanceof Error ? opts.cause.message : String(opts.cause);
    }
  }

  /** Safe, client-facing JSON shape — never includes the cause / stack. */
  toJSON() {
    return {
      tool: this.tool,
      kind: this.kind,
      message: this.message,
      retryable: this.retryable,
    };
  }
}

/** Convenience constructors so call sites stay terse. */
export const errInvalidInput = (tool: string, message: string) =>
  new LegalToolError(tool, "invalid_input", message, { retryable: false });

export const errNotFound = (tool: string, message: string) =>
  new LegalToolError(tool, "not_found", message, { retryable: false });

export const errTimeout = (tool: string, message: string) =>
  new LegalToolError(tool, "timeout", message, { retryable: true });

export const errDatabaseUnavailable = (tool: string, message: string, cause?: unknown) =>
  new LegalToolError(tool, "database_unavailable", message, { retryable: true, cause });

export const errEmbeddingUnavailable = (tool: string, message: string) =>
  new LegalToolError(tool, "embedding_unavailable", message, { retryable: true });

export const errRateLimited = (tool: string, message: string) =>
  new LegalToolError(tool, "rate_limited", message, { retryable: true });

export const errInternal = (tool: string, message: string, cause?: unknown) =>
  new LegalToolError(tool, "internal", message, { retryable: false, cause });

/**
 * Result type for adapter functions that may fail.
 * Mirrors Go's `(value, error)` pattern without try/catch noise.
 */
export type Result<T> =
  | { ok: true; value: T; error: null }
  | { ok: false; value: null; error: LegalToolError };

export function okResult<T>(value: T): Result<T> {
  return { ok: true, value, error: null };
}

export function errResult<T>(error: LegalToolError): Result<T> {
  return { ok: false, value: null, error };
}
