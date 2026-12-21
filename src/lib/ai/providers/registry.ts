/**
 * Provider Registry — discovers and orders available AI providers.
 *
 * Providers are built from:
 *   1. Gemini (if GEMINI_API_KEY is set)
 *   2. OpenAI-compatible providers (each if its *_API_KEY is set)
 *
 * Order is configurable via AI_PROVIDERS env var:
 *   AI_PROVIDERS=gemini,xai,deepseek,openai,openrouter,groq
 *
 * If AI_PROVIDERS is not set, a sensible default order is used.
 */

import type { AIProvider } from "./types";
import { GeminiProvider } from "./gemini";
import { createProviders } from "./openai-compatible";

const CUSTOM_ORDER = process.env.AI_PROVIDERS
  ? process.env.AI_PROVIDERS.split(",").map((s) => s.trim().toLowerCase())
  : null;

let _providers: AIProvider[] | null = null;

/**
 * Get all configured providers, ordered by priority.
 * Providers without API keys are excluded.
 * Result is cached after first call.
 */
export function getProviders(): AIProvider[] {
  if (_providers) return _providers;

  const all: AIProvider[] = [new GeminiProvider(0), ...createProviders()];

  // Filter to only configured providers
  const configured = all.filter((p) => p.isConfigured);

  if (CUSTOM_ORDER) {
    // Apply user-specified order; providers not in the list go at the end
    const orderMap = new Map(CUSTOM_ORDER.map((name, i) => [name, i]));
    configured.sort((a, b) => {
      const ai = orderMap.has(a.name) ? orderMap.get(a.name)! : 999;
      const bi = orderMap.has(b.name) ? orderMap.get(b.name)! : 999;
      return ai - bi;
    });
  } else {
    configured.sort((a, b) => a.priority - b.priority);
  }

  // Reassign priorities based on final order
  configured.forEach((p, i) => {
    p.priority = i;
  });

  _providers = configured;

  if (configured.length === 0) {
    console.warn(
      "[ai-router] No AI providers configured. " +
      "Set at least one of: GEMINI_API_KEY, XAI_API_KEY, DEEPSEEK_API_KEY, " +
      "OPENAI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY",
    );
  } else {
    console.log(
      `[ai-router] Configured providers (in order): ${configured.map((p) => p.name).join(", ")}`,
    );
  }

  return _providers;
}

/**
 * Reset the cached providers (for testing).
 */
export function resetProviders(): void {
  _providers = null;
}
