import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * LLM escalation brain — pure validation + provider adapter tests.
 *
 * The z-ai client module is mocked so the zai-path tests are hermetic (they
 * never depend on the optional package actually being installed), and the
 * Gemini path is tested through the injectable fetchImpl like the rest of
 * the voice suite.
 */

vi.mock("@/lib/zai-client", () => ({
  loadZaiClient: vi.fn(async () => null),
  __resetZaiClientForTests: vi.fn(),
}));

import {
  brainProviderFor,
  escalateTurn,
  extractJsonEnvelope,
  sanitizeLlmReply,
  toGeminiFunctionDeclarations,
  validateToolCall,
} from "@/lib/concierge/llm-brain";
import { loadZaiClient } from "@/lib/zai-client";
import type { ZaiClient } from "@/lib/zai-client";

const noEnv: Record<string, string | undefined> = {};

beforeEach(() => {
  vi.mocked(loadZaiClient).mockReset();
  vi.mocked(loadZaiClient).mockResolvedValue(null);
});

/* ── tool call validation ─────────────────────────────────────────── */

describe("validateToolCall", () => {
  it("accepts a fully valid call and normalizes its args", () => {
    const call = validateToolCall("filter_legal_services", {
      kind: "lawyers",
      practiceArea: "labor",
      city: "Dubai",
    });
    expect(call).toEqual({
      name: "filter_legal_services",
      args: { kind: "lawyers", practiceArea: "labor", city: "Dubai" },
    });
  });

  it("defaults open_document_wizard.mode to draft when omitted", () => {
    const call = validateToolCall("open_document_wizard", { target: "rental-agreement" });
    expect(call).toEqual({
      name: "open_document_wizard",
      args: { target: "rental-agreement", mode: "draft" },
    });
  });

  it("rejects unknown tool names (the model can never invent actions)", () => {
    expect(validateToolCall("delete_everything", {})).toBeNull();
    expect(validateToolCall("filter-legal-services", { kind: "services" })).toBeNull();
    expect(validateToolCall(undefined, {})).toBeNull();
    expect(validateToolCall(null, {})).toBeNull();
  });

  it("rejects enum violations", () => {
    expect(validateToolCall("filter_legal_services", { kind: "everything" })).toBeNull();
    expect(validateToolCall("contact_provider", { channel: "phone-call" })).toBeNull();
    expect(validateToolCall("open_document_wizard", { target: "made-up-template", mode: "draft" })).toBeNull();
    expect(validateToolCall("filter_legal_services", { kind: "lawyers", practiceArea: "space-law" })).toBeNull();
  });

  it("rejects missing required parameters and non-object args", () => {
    expect(validateToolCall("track_case", {})).toBeNull();
    expect(validateToolCall("contact_provider", { practiceArea: "labor" })).toBeNull();
    expect(validateToolCall("track_case", "PAY-123")).toBeNull();
    expect(validateToolCall("track_case", ["/etc/passwd"])).toBeNull();
  });

  it("drops unknown parameters instead of trusting them", () => {
    const call = validateToolCall("track_case", {
      reference: "PAY-20260101-ABCDEF",
      sqlInjection: "'; DROP TABLE users; --",
    });
    expect(call?.args).toEqual({ reference: "PAY-20260101-ABCDEF" });
  });
});

/* ── reply hygiene ─────────────────────────────────────────────────── */

describe("sanitizeLlmReply", () => {
  it("strips markdown decoration and fences", () => {
    const out = sanitizeLlmReply("```json\n**Hello** there\n# Heading line\n```", "en");
    expect(out).toBe("Hello there\nHeading line");
  });

  it("rejects replies written in the wrong language", () => {
    // An Arabic conversation must never show an English-only draft.
    expect(sanitizeLlmReply("Sorry, I cannot help with that.", "ar")).toBeNull();
    expect(sanitizeLlmReply("عذراً، لا أستطيع مساعدتك بذلك.", "en")).toBeNull();
  });

  it("accepts bilingual-safe replies for the right locales", () => {
    expect(sanitizeLlmReply("حقوقك محفوظة بموجب قانون العمل.", "ar")).toContain("حقوقك");
    expect(sanitizeLlmReply("Your rights are protected.", "en")).toContain("rights");
  });

  it("truncates over-long drafts at a sentence boundary", () => {
    const long = "جملة أولى كاملة. ".repeat(120); // ~2160 chars
    const out = sanitizeLlmReply(long, "ar");
    expect(out).toBeTruthy();
    expect(out!.length).toBeLessThanOrEqual(1110);
    expect(out!.endsWith("…")).toBe(true);
  });

  it("rejects empty output", () => {
    expect(sanitizeLlmReply("   \n  ", "ar")).toBeNull();
  });
});

/* ── z-ai JSON envelope ─────────────────────────────────────────────── */

describe("extractJsonEnvelope", () => {
  it("parses clean JSON", () => {
    expect(extractJsonEnvelope('{"reply":"hi"}')).toEqual({ reply: "hi" });
  });

  it("parses fenced JSON with surrounding prose", () => {
    const raw = 'Sure! Here is my answer:\n```json\n{"toolCall":{"name":"track_case","args":{"reference":"cm123"}}}\n```\nHope that helps.';
    expect(extractJsonEnvelope(raw)).toEqual({
      toolCall: { name: "track_case", args: { reference: "cm123" } },
    });
  });

  it("returns null for non-JSON output", () => {
    expect(extractJsonEnvelope("I don't understand")).toBeNull();
    expect(extractJsonEnvelope("")).toBeNull();
  });
});

/* ── Gemini declarations ────────────────────────────────────────────── */

describe("toGeminiFunctionDeclarations", () => {
  it("exposes all four tools with Gemini-native types, enums and required params", () => {
    const decls = toGeminiFunctionDeclarations();
    expect(decls.map((d) => d.name).sort()).toEqual([
      "contact_provider",
      "filter_legal_services",
      "open_document_wizard",
      "track_case",
    ]);
    const filter = decls.find((d) => d.name === "filter_legal_services")!;
    expect(filter.parameters.type).toBe("OBJECT");
    const kindParam = filter.parameters.properties.kind as { enum?: string[] };
    expect(kindParam.enum).toContain("qa");
    expect(filter.parameters.required).toEqual(["kind"]);
    const track = decls.find((d) => d.name === "track_case")!;
    expect(track.parameters.required).toEqual(["reference"]);
  });
});

/* ── provider selection + end-to-end (mocked) ──────────────────────── */

describe("escalateTurn", () => {
  it("uses Gemini when its key is configured, and maps a native function call", async () => {
    const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toContain("gemini-3.8-flash:generateContent");
      const body = JSON.parse(String(init?.body)) as {
        tools: Array<{ functionDeclarations: unknown[] }>;
        contents: unknown[];
        system_instruction: { parts: Array<{ text: string }> };
      };
      // Native tool schema passed to Gemini.
      expect(body.tools[0].functionDeclarations.length).toBe(4);
      // Persona prompt forbids formal legal advice.
      expect(body.system_instruction.parts[0].text).toContain("never claim to be");
      expect(body.system_instruction.parts[0].text).toContain("NOT a lawyer");
      return jsonResponse(200, {
        candidates: [
          {
            content: {
              parts: [
                { functionCall: { name: "filter_legal_services", args: { kind: "lawyers", practiceArea: "labor" } } },
              ],
            },
          },
        ],
      });
    });
    const out = await escalateTurn({
      text: "who can help with unpaid wages",
      locale: "en",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out).toEqual({
      provider: "gemini",
      toolCall: { name: "filter_legal_services", args: { kind: "lawyers", practiceArea: "labor" } },
    });
  });

  it("maps a Gemini TEXT answer to a sanitized reply", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        candidates: [{ content: { parts: [{ text: "Under UAE labor law you may file a wage claim. Consider a licensed lawyer for your case." }] } }],
      }),
    );
    const out = await escalateTurn({
      text: "my employer has not paid me, what can I do?",
      locale: "en",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out?.provider).toBe("gemini");
    expect(out?.text).toContain("wage claim");
    expect(out?.toolCall).toBeUndefined();
  });

  it("rejects a Gemini call for an invalid tool (falls back to null → deterministic turn)", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        candidates: [
          { content: { parts: [{ functionCall: { name: "hack_the_db", args: { q: "DROP TABLE" } } }] } },
        ],
      }),
    );
    const out = await escalateTurn({
      text: "help",
      locale: "en",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out).toBeNull();
  });

  it("returns null when Gemini errors (never blocks the deterministic turn)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(500, { error: { message: "boom" } }));
    const out = await escalateTurn({
      text: "help me",
      locale: "en",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out).toBeNull();
  });

  it("uses the bundled preview LLM when no Gemini key exists", async () => {
    const fake: ZaiClient = {
      audio: { tts: { create: async () => new Response("") } },
      chat: {
        completions: {
          create: async (opts: { messages: Array<{ role: string; content: string }> }) => {
            // The system prompt carries the strict JSON envelope instruction.
            const system = opts.messages[0]?.content ?? "";
            expect(system).toContain('"toolCall"');
            expect(system).toContain("Reply ONLY in Modern Standard Arabic");
            expect(opts.messages.at(-1)?.content).toBe("شو حقوقي؟");
            return {
              choices: [
                { message: { content: '```json\n{"reply":"حقوقك محفوظة بموجب القانون الإماراتي."}\n```' } },
              ],
            };
          },
        },
      },
    };
    vi.mocked(loadZaiClient).mockResolvedValue(fake);
    expect(brainProviderFor(noEnv)).toBe("zai");
    const out = await escalateTurn({ text: "شو حقوقي؟", locale: "ar", env: noEnv });
    expect(out).toEqual({
      provider: "zai",
      text: "حقوقك محفوظة بموجب القانون الإماراتي.",
    });
  });

  it("returns null when the preview LLM is not installed (production deploys)", async () => {
    vi.mocked(loadZaiClient).mockResolvedValue(null);
    const out = await escalateTurn({ text: "help", locale: "en", env: noEnv });
    expect(out).toBeNull();
  });

  it("maps a preview-LLM tool decision through the same validators", async () => {
    const fake: ZaiClient = {
      audio: { tts: { create: async () => new Response("") } },
      chat: {
        completions: {
          create: async () => ({
            choices: [{ message: { content: '{"toolCall":{"name":"track_case","args":{"reference":"cm3x8r2k5q"}}}' } }],
          }),
        },
      },
    };
    vi.mocked(loadZaiClient).mockResolvedValue(fake);
    const out = await escalateTurn({ text: "cm3x8r2k5q?", locale: "ar", env: noEnv });
    expect(out).toEqual({
      provider: "zai",
      toolCall: { name: "track_case", args: { reference: "cm3x8r2k5q" } },
    });
  });

  it("ignores empty escalation input", async () => {
    expect(await escalateTurn({ text: "   ", locale: "ar", env: { GEMINI_API_KEY: "g" } })).toBeNull();
  });
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
