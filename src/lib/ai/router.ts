/**
 * AI Fallback Router — tries providers in order until one succeeds.
 *
 * Usage:
 *   import { generateText } from "@/lib/ai/router";
 *   const result = await generateText({ prompt: "..." });
 *   if (result.ok) { ... } else { ... all providers failed }
 *
 * The router:
 *   1. Tries each configured provider in priority order
 *   2. On failure (auth error, rate limit, model not found, timeout, network error),
 *      logs the failure and moves to the next provider
 *   3. Returns a clear error only when ALL providers fail
 *   4. Logs which provider succeeded for observability
 */

import { getProviders } from "./providers/registry";
import type { GenerateTextOptions, GenerateTextResponse, GenerateTextResult } from "./providers/types";

export type { GenerateTextOptions, GenerateTextResponse, GenerateTextResult };

/**
 * Try all configured providers in order. Returns the first successful result,
 * or a combined error if all fail.
 */
export async function generateText(options: GenerateTextOptions): Promise<GenerateTextResponse> {
  const providers = getProviders();
  if (providers.length === 0) {
    return {
      ok: false,
      provider: "none",
      error:
        "No AI providers configured. Set at least one API key: " +
        "GEMINI_API_KEY, XAI_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, " +
        "OPENROUTER_API_KEY, GROQ_API_KEY",
    };
  }

  const errors: Array<{ provider: string; error: string; status?: number }> = [];
  const timeoutMs = options.timeoutMs ?? 45_000;

  for (const provider of providers) {
    const result = await provider.generateText({ ...options, timeoutMs });

    if (result.ok) {
      // Success — log and return
      console.log(
        `[ai-router] ${provider.name} succeeded in ${result.latencyMs}ms (model: ${result.model})`,
      );
      return result;
    }

    // Failure — log and continue to next provider
    const statusStr = result.status ? ` [HTTP ${result.status}]` : "";
    console.warn(
      `[ai-router] ${provider.name} failed${statusStr}: ${result.error}`,
    );
    errors.push({ provider: provider.name, error: result.error, status: result.status });
  }

  // All providers failed
  const summary = errors.map((e) => `${e.provider}: ${e.error}`).join("; ");
  console.error(`[ai-router] ALL providers failed. Summary: ${summary}`);

  return {
    ok: false,
    provider: "all_failed",
    error: `All ${errors.length} AI providers failed: ${summary}`,
  };
}

/**
 * Check if any provider is available.
 */
export function hasAvailableProvider(): boolean {
  return getProviders().length > 0;
}

/**
 * Get the names of all configured providers (for debugging / status pages).
 */
export function getConfiguredProviders(): string[] {
  return getProviders().map((p) => p.name);
}
