/**
 * Gemini provider adapter — wraps the existing @google/generative-ai SDK.
 *
 * This is the primary provider. It uses the same SDK that ai-gemini.ts
 * already uses, but exposes it through the unified AIProvider interface.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import type { AIProvider, GenerateTextOptions, GenerateTextResponse } from "./types";

const API_KEY = process.env.GEMINI_API_KEY;
const DEFAULT_MODEL = process.env.GEMINI_TEXT_MODEL || "gemini-3.8-flash";

const genAI = API_KEY ? new GoogleGenerativeAI(API_KEY) : null;

export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  readonly priority: number;

  get isConfigured(): boolean {
    return Boolean(genAI);
  }

  constructor(priority = 0) {
    this.priority = priority;
  }

  async generateText(options: GenerateTextOptions): Promise<GenerateTextResponse> {
    if (!genAI) {
      return { ok: false, provider: this.name, error: "GEMINI_API_KEY not configured" };
    }

    const model = genAI.getGenerativeModel({
      model: DEFAULT_MODEL,
      generationConfig: {
        temperature: options.temperature ?? 0.2,
        topP: options.topP ?? 0.8,
        maxOutputTokens: options.maxOutputTokens ?? 4096,
      },
    });

    const timeoutMs = options.timeoutMs ?? 45_000;
    const startedAt = Date.now();

    try {
      const prompt = options.systemMessage
        ? `${options.systemMessage}\n\n${options.prompt}`
        : options.prompt;

      const result = await withTimeout(
        model.generateContent(prompt),
        timeoutMs,
        `gemini:${DEFAULT_MODEL}`,
      );

      const text = result.response.text();
      return {
        ok: true,
        text,
        provider: this.name,
        model: DEFAULT_MODEL,
        latencyMs: Date.now() - startedAt,
      };
    } catch (e) {
      return {
        ok: false,
        provider: this.name,
        error: e instanceof Error ? e.message : String(e),
        status: extractStatus(e),
      };
    }
  }
}

// ---------- helpers ----------

function extractStatus(e: unknown): number | undefined {
  const msg = e instanceof Error ? e.message : String(e);
  // Gemini SDK wraps HTTP errors; try to extract status
  const m = msg.match(/\b(4\d{2}|5\d{2})\b/);
  return m ? Number(m[1]) : undefined;
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>(
    (_, reject) => (timer = setTimeout(() => reject(new Error(`[${label}] timed out after ${ms}ms`)), ms)),
  );
  return Promise.race([p, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
