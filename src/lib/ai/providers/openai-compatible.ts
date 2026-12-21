/**
 * OpenAI-compatible provider adapter — works with any provider that
 * exposes the POST /v1/chat/completions endpoint (OpenAI, DeepSeek,
 * xAI/Grok, OpenRouter, Groq, Mistral, Together.ai, etc.).
 *
 * Each provider is configured via env vars:
 *   <PROVIDER>_API_KEY   — required
 *   <PROVIDER>_MODEL     — optional override
 *   <PROVIDER>_BASE_URL  — optional override (defaults to provider's official URL)
 */

import type { AIProvider, GenerateTextOptions, GenerateTextResponse } from "./types";

export interface OpenAICompatibleConfig {
  /** Unique name, e.g. "deepseek", "xai". */
  name: string;
  /** Env var prefix, e.g. "DEEPSEEK" → reads DEEPSEEK_API_KEY. */
  envPrefix: string;
  /** Default base URL for this provider's API. */
  defaultBaseUrl: string;
  /** Default model name if none set via env. */
  defaultModel: string;
  /** Priority (lower = tried first). */
  priority: number;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletionResponse {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string; code?: number };
}

export class OpenAICompatibleProvider implements AIProvider {
  readonly name: string;
  readonly priority: number;

  private apiKey: string | undefined;
  private model: string;
  private baseUrl: string;

  get isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  constructor(config: OpenAICompatibleConfig) {
    this.name = config.name;
    this.priority = config.priority;
    this.apiKey = process.env[`${config.envPrefix}_API_KEY`];
    this.model = process.env[`${config.envPrefix}_MODEL`] || config.defaultModel;
    this.baseUrl = (process.env[`${config.envPrefix}_BASE_URL`] || config.defaultBaseUrl).replace(/\/+$/, "");
  }

  async generateText(options: GenerateTextOptions): Promise<GenerateTextResponse> {
    if (!this.apiKey) {
      return { ok: false, provider: this.name, error: `${this.name.toUpperCase()}_API_KEY not configured` };
    }

    const messages: ChatMessage[] = [];
    if (options.systemMessage) {
      messages.push({ role: "system", content: options.systemMessage });
    }
    messages.push({ role: "user", content: options.prompt });

    const timeoutMs = options.timeoutMs ?? 45_000;
    const startedAt = Date.now();

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const res = await fetch(`${this.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: options.temperature ?? 0.2,
          top_p: options.topP ?? 0.8,
          max_tokens: options.maxOutputTokens ?? 4096,
          ...(options.prompt.includes('"situation_summary"') || options.prompt.includes("JSON")
            ? { response_format: { type: "json_object" } }
            : {}),
        }),
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!res.ok) {
        let bodyText = "";
        try {
          const j = (await res.json()) as ChatCompletionResponse;
          bodyText = j.error?.message || JSON.stringify(j).slice(0, 300);
        } catch {
          bodyText = (await res.text().catch(() => "")).slice(0, 300);
        }
        return {
          ok: false,
          provider: this.name,
          error: `HTTP ${res.status}: ${bodyText}`,
          status: res.status,
        };
      }

      const body = (await res.json()) as ChatCompletionResponse;
      const text = body.choices?.[0]?.message?.content;
      if (!text) {
        return { ok: false, provider: this.name, error: "Empty response from provider" };
      }

      return {
        ok: true,
        text,
        provider: this.name,
        model: this.model,
        latencyMs: Date.now() - startedAt,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // AbortError means timeout
      const isTimeout = msg.includes("abort") || msg.includes("timed out");
      return {
        ok: false,
        provider: this.name,
        error: isTimeout ? `${this.name} timed out after ${timeoutMs}ms` : msg,
      };
    }
  }
}

// ---------- Pre-configured provider instances ----------
// Each is only instantiated if its env vars are set.

export function createProviders(): OpenAICompatibleProvider[] {
  const configs: OpenAICompatibleConfig[] = [
    {
      name: "xai",
      envPrefix: "XAI",
      defaultBaseUrl: "https://api.x.ai",
      defaultModel: "grok-3-mini",
      priority: 2,
    },
    {
      name: "deepseek",
      envPrefix: "DEEPSEEK",
      defaultBaseUrl: "https://api.deepseek.com",
      defaultModel: "deepseek-chat",
      priority: 3,
    },
    {
      name: "openai",
      envPrefix: "OPENAI",
      defaultBaseUrl: "https://api.openai.com",
      defaultModel: "gpt-4o-mini",
      priority: 4,
    },
    {
      name: "openrouter",
      envPrefix: "OPENROUTER",
      defaultBaseUrl: "https://openrouter.ai/api",
      defaultModel: "meta-llama/llama-3.1-8b-instruct:free",
      priority: 5,
    },
    {
      name: "groq",
      envPrefix: "GROQ",
      defaultBaseUrl: "https://api.groq.com/openai",
      defaultModel: "llama-3.1-8b-instant",
      priority: 6,
    },
    {
      name: "mistral",
      envPrefix: "MISTRAL",
      defaultBaseUrl: "https://api.mistral.ai",
      defaultModel: "mistral-small-latest",
      priority: 7,
    },
    {
      name: "together",
      envPrefix: "TOGETHER",
      defaultBaseUrl: "https://api.together.xyz",
      defaultModel: "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo",
      priority: 8,
    },
  ];

  return configs.map((c) => new OpenAICompatibleProvider(c));
}
