/**
 * AI Multi-Provider System — Public API.
 *
 * Import from here:
 *   import { generateText, hasAvailableProvider } from "@/lib/ai";
 */

export { generateText, hasAvailableProvider, getConfiguredProviders } from "./router";
export type { GenerateTextOptions, GenerateTextResponse, GenerateTextResult } from "./router";
