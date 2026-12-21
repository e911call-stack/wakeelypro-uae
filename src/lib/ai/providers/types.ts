/**
 * Unified AI Provider Interface — Multi-provider fallback system.
 *
 * Every AI text-generation provider must implement this interface.
 * The fallback router (`src/lib/ai/router.ts`) calls these methods
 * in priority order, catching failures and moving to the next provider.
 */

export interface GenerateTextOptions {
  /** The full prompt (system + user combined, or user-only). */
  prompt: string;
  /** Optional separate system message (providers that support it natively). */
  systemMessage?: string;
  /** Sampling temperature (0–1). Default 0.2. */
  temperature?: number;
  /** Nucleus sampling (0–1). Default 0.8. */
  topP?: number;
  /** Max output tokens. Default 4096. */
  maxOutputTokens?: number;
  /** Per-call timeout in ms. Default 45 000. */
  timeoutMs?: number;
}

export interface GenerateTextResult {
  ok: true;
  text: string;
  /** Which provider actually served this call. */
  provider: string;
  /** Model name used. */
  model: string;
  /** Latency in ms. */
  latencyMs: number;
}

export interface GenerateTextError {
  ok: false;
  provider: string;
  error: string;
  /** HTTP status code if available. */
  status?: number;
}

export type GenerateTextResponse = GenerateTextResult | GenerateTextError;

/**
 * A single AI provider adapter.
 */
export interface AIProvider {
  /** Unique name, e.g. "gemini", "openai", "deepseek". */
  readonly name: string;
  /** Whether this provider has a valid API key configured. */
  readonly isConfigured: boolean;
  /** Priority (lower = tried first). Set from env or registry order. */
  priority: number;

  /**
   * Generate text from a prompt.
   * Returns a structured result so the caller knows which provider served.
   */
  generateText(options: GenerateTextOptions): Promise<GenerateTextResponse>;
}
