import "server-only";

/**
 * Legal Aid Concierge — the LLM escalation brain.
 *
 * The deterministic engine (nlu.ts + engine.ts) answers the strong majority
 * of turns instantly and for free. This module handles the rest: when the
 * engine marks a turn `escalatable` (nothing matched, or a long free-form
 * legal question), /api/concierge/chat asks the brain to either
 *
 *   a) DECIDE a tool call — validated against the SAME declarations the
 *      deterministic engine uses (src/lib/concierge/tools.ts) and rendered
 *      with the SAME curated bilingual copy (engine.buildToolTurn), so the
 *      brain can never invent an action the platform doesn't have, or
 *   b) DRAFT a short informational reply — informed navigation under
 *      UAE law, never legal advice, always routed toward a human
 *      channel.
 *
 * Providers (first available wins):
 *   - Gemini via GEMINI_API_KEY with NATIVE function calling — the tool
 *     schemas in tools.ts were shaped for exactly this (mirroring
 *     src/lib/legal-corpus/tool-declarations.ts).
 *   - The bundled preview LLM (z-ai sdk) with an equivalent JSON envelope —
 *     the brain is fully testable without either.
 *
 * Every model output passes the same validators: an unknown tool name, a
 * bad enum value, a missing required parameter, a reply in the wrong
 * language, or markdown noise makes the result null — the client then shows
 * the deterministic fallback turn. The brain can only ever IMPROVE a turn,
 * never degrade it.
 */

import {
  CONCIERGE_TOOL_DECLARATIONS,
  CONCIERGE_TOOL_NAMES,
} from "./tools";
import type {
  ConciergeLocale,
  ConciergeToolCall,
  ConciergeToolName,
  ToolDeclaration,
} from "./types";
import { loadZaiClient } from "@/lib/zai-client";

export interface LlmBrainHistoryItem {
  role: "user" | "assistant";
  text: string;
}

export interface LlmBrainResult {
  provider: "gemini" | "zai";
  /** Drafted reply (absent when the brain decided a tool call instead). */
  text?: string;
  /** Validated tool decision (absent when the brain drafted a reply). */
  toolCall?: ConciergeToolCall;
}

export interface EscalateOptions {
  text: string;
  locale: ConciergeLocale;
  history?: LlmBrainHistoryItem[];
  env?: Record<string, string | undefined>;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/* ------------------------------------------------------------------ */
/* Tool-call validation (shared by both providers)                     */
/* ------------------------------------------------------------------ */

/** Required parameters per tool (documented in tools.ts descriptions). */
const REQUIRED_PARAMS: Record<ConciergeToolName, string[]> = {
  filter_legal_services: ["kind"],
  track_case: ["reference"],
  open_document_wizard: ["target"],
  contact_provider: ["channel"],
};

/**
 * Validates an LLM-produced tool call against the platform's declarations.
 * Returns the typed call, or null for ANY deviation — unknown names, wrong
 * types, enum violations, missing required parameters. Unknown parameters
 * are dropped rather than trusted.
 */
export function validateToolCall(
  name: unknown,
  rawArgs: unknown,
): ConciergeToolCall | null {
  if (typeof name !== "string" || !CONCIERGE_TOOL_NAMES.includes(name as ConciergeToolName)) {
    return null;
  }
  const toolName = name as ConciergeToolName;
  const decl: ToolDeclaration = CONCIERGE_TOOL_DECLARATIONS[toolName];
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  if (typeof args !== "object" || args === null || Array.isArray(args)) return null;

  const out: Record<string, string> = {};
  for (const [key, param] of Object.entries(decl.parameters)) {
    const value = args[key];
    if (value === undefined || value === null || value === "") {
      // open_document_wizard.mode defaults to draft (the NLU does the same).
      if (toolName === "open_document_wizard" && key === "mode") {
        out.mode = "draft";
        continue;
      }
      continue; // optional, absent
    }
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (param.enum && !param.enum.includes(trimmed)) return null;
    if (trimmed.length === 0 || trimmed.length > 200) return null;
    out[key] = trimmed;
  }
  for (const required of REQUIRED_PARAMS[toolName]) {
    if (!out[required]) return null;
  }
  return { name: toolName, args: out } as ConciergeToolCall;
}

/* ------------------------------------------------------------------ */
/* Output hygiene                                                      */
/* ------------------------------------------------------------------ */

/**
 * Cleans a drafted reply: strips markdown decoration, collapses whitespace
 * and truncates at a sentence boundary. Returns null when the reply is in
 * the wrong language for the active locale or is empty after cleanup.
 */
export function sanitizeLlmReply(raw: string, locale: ConciergeLocale): string | null {
  let text = raw
    .replace(/```[a-z]*\n?/gi, "")
    .replace(/\*\*/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\s*\n{3,}\s*/g, "\n\n")
    .trim();
  if (!text) return null;
  const max = 1100; // < voice maxTtsChars (1200) and comfortable to read
  if (text.length > max) {
    const cut = Math.max(
      text.slice(0, max).lastIndexOf("."),
      text.slice(0, max).lastIndexOf("؟"),
      text.slice(0, max).lastIndexOf("!"),
      text.slice(0, max).lastIndexOf("،"),
    );
    text = (cut > max * 0.5 ? text.slice(0, cut + 1) : text.slice(0, max)) + " …";
  }
  // Language guard: an Arabic conversation must be answered in Arabic and
  // vice versa — otherwise the reply is rejected and the fallback shows.
  const hasArabic = /[\u0600-\u06FF]/.test(text);
  const hasLatin = /[a-z]/i.test(text);
  if (locale === "ar" && !hasArabic) return null;
  if (locale === "en" && !hasLatin) return null;
  return text;
}

/* ------------------------------------------------------------------ */
/* System prompt + schema serialization                                */
/* ------------------------------------------------------------------ */

function toolSchemasAsText(locale: ConciergeLocale): string {
  return CONCIERGE_TOOL_NAMES.map((name) => {
    const d = CONCIERGE_TOOL_DECLARATIONS[name];
    const params = Object.entries(d.parameters)
      .map(([key, p]) => {
        const enumPart = p.enum ? ` one of [${p.enum.join("|")}]` : "";
        const req = REQUIRED_PARAMS[name].includes(key) ? " (required)" : "";
        return `    ${key}: ${p.type}${enumPart}${req} — ${p.description[locale]}`;
      })
      .join("\n");
    return `  ${name} — ${d.description[locale]}\n${params}`;
  }).join("\n");
}

/**
 * The persona + rules. Gemini receives this with NATIVE function declarations
 * (no JSON envelope needed); the z-ai preview provider receives the same
 * text plus the strict JSON envelope instruction.
 */
function buildSystemPrompt(locale: ConciergeLocale, opts: { jsonEnvelope: boolean }): string {
  const langRule =
    locale === "ar"
      ? "Reply ONLY in Modern Standard Arabic. Never mix Latin text into the reply."
      : "Reply ONLY in English. Never mix Arabic script into the reply.";
  return [
    "You are the escalation brain of the WakeelyPro Legal Aid Concierge — a legal-aid platform under the jurisdiction of the United Arab Emirates.",
    "The deterministic engine could NOT handle the user's message; you are the last stop before a generic fallback reply.",
    "Rules:",
    "1. " + langRule,
    "2. You inform and navigate; you are NOT a lawyer and never claim to be. Never invent laws, article numbers, court fees, deadlines, case outcomes or statuses. If you are not sure, say so and route the user to a human channel.",
    "3. You do NOT know the platform's live catalog — never name, describe or price specific services or lawyers yourself. When the catalog matters, decide the filter_legal_services tool and let the platform list them.",
    "4. Prefer a tool call when one clearly fits (filtering, tracking, document wizards, contacting providers). Call a tool ONLY with parameters exactly as declared — never invent parameter values.",
    "5. Otherwise draft a short, warm, practical reply: at most ~120 words, plain paragraphs or bullet lines, concrete general next steps. When a lawyer may be needed, say so in general terms only and point to the directory of licensed lawyers; never recommend, name or rank a lawyer.",
    locale === "ar"
      ? "6. لا تقدّم استشارة قانونية رسمية — إرشاد معلوماتي فقط."
      : "6. Do not provide formal legal advice — informational guidance only.",
    "7. Answers are AI-generated for general legal education; never state or imply a lawyer reviewed them. Do not give case-specific strategy, predict outcomes or draft court filings. Never say \"we will connect you with a lawyer\". If the question is outside UAE law or the platform library, say so.",
    "Available tools:",
    toolSchemasAsText(locale),
    opts.jsonEnvelope
      ? 'OUTPUT FORMAT — reply with ONE JSON object and nothing else (no markdown fences): either {"toolCall":{"name":"<tool>","args":{...}}} or {"reply":"<your text>"}'
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/* ------------------------------------------------------------------ */
/* Gemini adapter (native function calling)                            */
/* ------------------------------------------------------------------ */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

type GeminiParamType = "OBJECT" | "STRING" | "NUMBER" | "BOOLEAN";

/** Converts the platform tool declarations to Gemini functionDeclarations. */
export function toGeminiFunctionDeclarations() {
  return CONCIERGE_TOOL_NAMES.map((name) => {
    const d = CONCIERGE_TOOL_DECLARATIONS[name];
    const typeOf = (t: string): GeminiParamType =>
      t === "string" ? "STRING" : t === "number" ? "NUMBER" : "BOOLEAN";
    const properties: Record<string, unknown> = {};
    for (const [key, p] of Object.entries(d.parameters)) {
      properties[key] = {
        type: typeOf(p.type),
        description: `${p.description.en}\nAR: ${p.description.ar}`,
        ...(p.enum ? { enum: p.enum } : {}),
      };
    }
    return {
      name,
      description: `${d.description.en}\nAR: ${d.description.ar}`,
      parameters: {
        type: "OBJECT" as GeminiParamType,
        properties,
        required: REQUIRED_PARAMS[name],
      },
    };
  });
}

interface GeminiPart {
  text?: string;
  functionCall?: { name?: string; args?: Record<string, unknown> };
}

function parseGeminiParts(json: Record<string, unknown>): { text: string; functionCall?: { name?: string; args?: Record<string, unknown> } } {
  const candidates = json.candidates as Array<Record<string, unknown>> | undefined;
  const content = candidates?.[0]?.content as Record<string, unknown> | undefined;
  const parts = content?.parts as GeminiPart[] | undefined;
  if (!Array.isArray(parts)) return { text: "" };
  let text = "";
  let functionCall: { name?: string; args?: Record<string, unknown> } | undefined;
  for (const p of parts) {
    if (p.functionCall) functionCall = p.functionCall;
    else if (typeof p.text === "string") text += p.text;
  }
  return { text: text.trim(), functionCall };
}

/** Gemini round-trip with native function calling. Returns null on failure. */
async function callGemini(opts: EscalateOptions): Promise<LlmBrainResult | null> {
  const env = opts.env ?? process.env;
  const key = env.GEMINI_API_KEY;
  if (!key) return null;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 14_000;
  const models = Array.from(
    new Set(
      [
        env.GEMINI_CONCIERGE_MODEL?.trim(),
        "gemini-3.8-flash",
        "gemini-2.5-flash",
      ].filter((m): m is string => Boolean(m)),
    ),
  );

  const contents = (opts.history ?? [])
    .slice(-8)
    .map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.text.slice(0, 400) }],
    }));
  contents.push({ role: "user", parts: [{ text: opts.text.slice(0, 400) }] });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    for (const model of models) {
      const res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          system_instruction: { parts: [{ text: buildSystemPrompt(opts.locale, { jsonEnvelope: false }) }] },
          contents,
          tools: [{ functionDeclarations: toGeminiFunctionDeclarations() }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 800 },
        }),
      });
      if (res.status === 404 || res.status === 503) continue; // retired / at capacity → next model
      if (!res.ok) {
        console.error(`[concierge-llm] gemini upstream status ${res.status}`);
        return null;
      }
      const json = (await res.json()) as Record<string, unknown>;
      const { text, functionCall } = parseGeminiParts(json);
      if (functionCall?.name) {
        const toolCall = validateToolCall(functionCall.name, functionCall.args);
        if (toolCall) return { provider: "gemini", toolCall };
        console.error("[concierge-llm] gemini tool call rejected by validation");
        return null;
      }
      const reply = text ? sanitizeLlmReply(text, opts.locale) : null;
      if (reply) return { provider: "gemini", text: reply };
      return null;
    }
    return null;
  } catch (e) {
    if (!(e instanceof Error && e.name === "AbortError")) {
      console.error("[concierge-llm] gemini request failed:", e instanceof Error ? e.message : String(e));
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* z-ai preview adapter (strict JSON envelope)                         */
/* ------------------------------------------------------------------ */

/** Extracts the first JSON object from a possibly fenced/noisy reply. */
export function extractJsonEnvelope(raw: string): { toolCall?: unknown; reply?: unknown } | null {
  const cleaned = raw.replace(/```[a-z]*\n?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
      toolCall?: { name?: unknown; args?: unknown };
      reply?: unknown;
    };
    return parsed ?? null;
  } catch {
    return null;
  }
}

/** The bundled preview LLM. Returns null on failure. */
async function callZai(opts: EscalateOptions): Promise<LlmBrainResult | null> {
  const timeoutMs = opts.timeoutMs ?? 14_000;
  const attempt: Promise<LlmBrainResult | null> = (async () => {
    const client = await loadZaiClient();
    if (!client) return null;
    const messages = [
      { role: "assistant", content: buildSystemPrompt(opts.locale, { jsonEnvelope: true }) },
      ...(opts.history ?? [])
        .slice(-8)
        .map((h) => ({ role: h.role, content: h.text.slice(0, 400) })),
      { role: "user", content: opts.text.slice(0, 400) },
    ];
    const completion = await client.chat.completions.create({
      messages,
      thinking: { type: "disabled" },
    });
    const raw = completion?.choices?.[0]?.message?.content ?? "";
    if (!raw) return null;
    const envelope = extractJsonEnvelope(raw);
    if (!envelope) return null;
    if (envelope.toolCall && typeof envelope.toolCall === "object") {
      const { name, args } = envelope.toolCall as { name?: unknown; args?: unknown };
      const toolCall = validateToolCall(name, args);
      if (toolCall) return { provider: "zai", toolCall };
      console.error("[concierge-llm] zai tool call rejected by validation");
      return null;
    }
    if (typeof envelope.reply === "string") {
      const reply = sanitizeLlmReply(envelope.reply, opts.locale);
      if (reply) return { provider: "zai", text: reply };
    }
    return null;
  })();
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
  return Promise.race([attempt, timeout]);
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

/**
 * Escalates one unresolved turn. Gemini wins when its key is configured
 * (production); the bundled preview LLM is the zero-config fallback. Any
 * failure, timeout or validation rejection resolves to null — the caller
 * then shows the deterministic fallback turn.
 */
export async function escalateTurn(opts: EscalateOptions): Promise<LlmBrainResult | null> {
  const env = opts.env ?? process.env;
  if (!opts.text.trim()) return null;
  if (env.GEMINI_API_KEY) return callGemini(opts);
  return callZai(opts);
}

/** Exposed for tests: which provider the current environment would use. */
export function brainProviderFor(env: Record<string, string | undefined>): "gemini" | "zai" | null {
  if (env.GEMINI_API_KEY) return "gemini";
  return "zai";
}
