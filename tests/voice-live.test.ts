import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Live (hands-free) concierge call — server contract tests:
 *   - config: persona rules + the 4 platform tools are what the model gets
 *   - POST /api/voice/live-token: fail-closed paid endpoint, mints a locked token
 *   - POST /api/voice/live-tool: validates every model tool call
 */

const authMock = vi.hoisted(() => ({ verifySession: vi.fn() }));
const rlMock = vi.hoisted(() => ({ enforceRateLimit: vi.fn() }));
const genaiMock = vi.hoisted(() => ({ create: vi.fn(), ctor: vi.fn() }));
const lawMock = vi.hoisted(() => ({ searchLegislation: vi.fn(), getProvision: vi.fn() }));

vi.mock("@/lib/auth", () => ({ verifySession: authMock.verifySession }));
// verifySessionStrict re-reads the live user; give it an active, non-revoked CITIZEN.
vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: vi.fn(async () => ({ role: "CITIZEN", sessionVersion: 0, revokedAt: null, twoFactorEnabled: false })) } },
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: rlMock.enforceRateLimit }));
vi.mock("@google/genai", () => ({
  Modality: { AUDIO: "AUDIO" },
  GoogleGenAI: class {
    authTokens = { create: genaiMock.create };
    constructor(opts: unknown) {
      genaiMock.ctor(opts);
    }
  },
}));

vi.mock("@/lib/legal-corpus", () => ({
  searchLegislation: lawMock.searchLegislation,
  getProvision: lawMock.getProvision,
}));

import {
  areVoiceLawToolsEnabled,
  buildLiveSystemInstruction,
  liveFunctionDeclarations,
  LIVE_SESSION_MINUTES,
} from "../src/lib/voice-live/config";
import { CONCIERGE_TOOL_NAMES } from "../src/lib/concierge/tools";
import { LAW_TOOL_NAMES, FREE_LAW_LOOKUPS } from "../src/lib/voice-live/law-tools";
import { POST as tokenPOST } from "../src/app/api/voice/live-token/route";
import { POST as toolPOST } from "../src/app/api/voice/live-tool/route";

function jsonReq(body: unknown): Request {
  return new Request("http://localhost/api/voice/x", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "1.2.3.4" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  authMock.verifySession.mockReset().mockResolvedValue(null);
  rlMock.enforceRateLimit.mockReset().mockResolvedValue(null);
  genaiMock.create.mockReset().mockResolvedValue({ name: "auth_tokens/abc" });
  genaiMock.ctor.mockReset();
});
afterEach(() => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.VOICE_LAW_TOOLS;
});

describe("live call config", () => {
  it("system instruction keeps the legal-safety rules and opening language", () => {
    const ar = buildLiveSystemInstruction("ar");
    const en = buildLiveSystemInstruction("en");
    expect(ar).toContain("Arabic by default");
    expect(en).toContain("English by default");
    for (const s of [ar, en]) {
      expect(s).toContain("NOT a lawyer");
      expect(s).toContain("Never invent");
      expect(s).toContain("track_case");
    }
  });

  it("exposes the platform's tools AND the two law-library tools to the model when VOICE_LAW_TOOLS=on", () => {
    process.env.VOICE_LAW_TOOLS = "on";
    expect(areVoiceLawToolsEnabled()).toBe(true);
    const names = liveFunctionDeclarations().map((d) => d.name);
    expect(names.sort()).toEqual([...CONCIERGE_TOOL_NAMES, ...LAW_TOOL_NAMES].sort());
  });

  it("instructs the model to ground law answers in the tool, never memory (switch on)", () => {
    process.env.VOICE_LAW_TOOLS = "on";
    const s = buildLiveSystemInstruction("en");
    expect(s).toContain("search_uae_law");
    expect(s).toContain("Never state a law, article number");
    expect(s).toContain("login_required");
  });

  it("VOICE_LAW_TOOLS defaults OFF unless set to \"on\"", () => {
    delete process.env.VOICE_LAW_TOOLS;
    expect(areVoiceLawToolsEnabled()).toBe(false);
    for (const v of ["off", "true", "1", "yes", ""]) {
      process.env.VOICE_LAW_TOOLS = v;
      expect(areVoiceLawToolsEnabled()).toBe(false);
    }
    process.env.VOICE_LAW_TOOLS = "on";
    expect(areVoiceLawToolsEnabled()).toBe(true);
    process.env.VOICE_LAW_TOOLS = " ON ";
    expect(areVoiceLawToolsEnabled()).toBe(true);
  });

  it("excludes law tools by default (switch off)", () => {
    delete process.env.VOICE_LAW_TOOLS;
    const names = liveFunctionDeclarations().map((d) => d.name);
    expect(names.sort()).toEqual([...CONCIERGE_TOOL_NAMES].sort());
    for (const n of LAW_TOOL_NAMES) expect(names).not.toContain(n);
  });

  it("switch off: instructions never promise law lookups and name no law tools", () => {
    delete process.env.VOICE_LAW_TOOLS;
    for (const s of [buildLiveSystemInstruction("en"), buildLiveSystemInstruction("ar")]) {
      expect(s).toContain("cannot look up UAE law");
      expect(s).toContain("Never promise");
      expect(s).toContain("NOT a lawyer");
      expect(s).not.toContain("search_uae_law");
      expect(s).not.toContain("get_uae_article");
      expect(s).not.toContain("login_required");
    }
  });
});

describe("POST /api/voice/live-token", () => {
  it("503 voice_not_configured without GEMINI_API_KEY", async () => {
    const res = await tokenPOST(jsonReq({ locale: "ar" }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("voice_not_configured");
  });

  it("returns the limiter's denial; degrades to in-memory (not 429-for-everyone) if the backend is down", async () => {
    process.env.GEMINI_API_KEY = "k";
    const denied = new Response(null, { status: 429 });
    rlMock.enforceRateLimit.mockResolvedValue(denied);
    const res = await tokenPOST(jsonReq({ locale: "ar" }));
    expect(res.status).toBe(429);
    expect(rlMock.enforceRateLimit.mock.calls[0][1]).toMatchObject({ bucket: "voice-live-token", failOpen: true });
    expect(genaiMock.create).not.toHaveBeenCalled();
  });

  it("mints a one-use token with persona, voice and tools locked in (law tools on)", async () => {
    process.env.VOICE_LAW_TOOLS = "on";
    process.env.GEMINI_API_KEY = "k";
    const res = await tokenPOST(jsonReq({ locale: "en" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.token).toBe("auth_tokens/abc");
    expect(data.maxSeconds).toBe(LIVE_SESSION_MINUTES * 60);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(genaiMock.ctor.mock.calls[0][0]).toMatchObject({ httpOptions: { apiVersion: "v1alpha" } });
    const cfg = genaiMock.create.mock.calls[0][0].config;
    expect(cfg.uses).toBe(1);
    const locked = cfg.liveConnectConstraints.config;
    expect(locked.responseModalities).toEqual(["AUDIO"]);
    expect(locked.systemInstruction).toContain("English by default");
    expect(locked.tools[0].functionDeclarations.length).toBe(CONCIERGE_TOOL_NAMES.length + LAW_TOOL_NAMES.length);
  });

  it("switch off: minted token config contains no law tools and no law instructions", async () => {
    delete process.env.VOICE_LAW_TOOLS;
    process.env.GEMINI_API_KEY = "k";
    const res = await tokenPOST(jsonReq({ locale: "en" }));
    expect(res.status).toBe(200);
    const cfg = genaiMock.create.mock.calls[0][0].config;
    const locked = cfg.liveConnectConstraints.config;
    const declared = (locked.tools[0].functionDeclarations as Array<{ name?: string }>).map((d) => d.name);
    expect(declared.sort()).toEqual([...CONCIERGE_TOOL_NAMES].sort());
    for (const n of LAW_TOOL_NAMES) expect(declared).not.toContain(n);
    expect(locked.systemInstruction).toContain("cannot look up UAE law");
    expect(locked.systemInstruction).not.toContain("search_uae_law");
  });

  it("502 when the provider fails (no key material leaked)", async () => {
    process.env.GEMINI_API_KEY = "secret-key";
    genaiMock.create.mockRejectedValue(new Error("boom"));
    const res = await tokenPOST(jsonReq({}));
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("secret-key");
  });
});

describe("POST /api/voice/live-tool", () => {
  it("renders a valid tool call with the engine's curated turn", async () => {
    const res = await toolPOST(
      jsonReq({ name: "filter_legal_services", args: { kind: "lawyers", practiceArea: "labor" }, locale: "en" }),
    );
    expect(res.status).toBe(200);
    const { turn } = await res.json();
    expect(turn.locale).toBe("en");
    expect(typeof turn.text).toBe("string");
  });

  it("track_case returns a toolCall for the client to execute", async () => {
    const res = await toolPOST(jsonReq({ name: "track_case", args: { reference: "ABC-123" }, locale: "ar" }));
    const { turn } = await res.json();
    expect(turn.toolCall).toMatchObject({ name: "track_case", args: { reference: "ABC-123" } });
  });

  it("rejects unknown tools, bad enums and missing params", async () => {
    for (const bad of [
      { name: "delete_everything", args: {} },
      { name: "filter_legal_services", args: { kind: "nope" } },
      { name: "track_case", args: {} },
    ]) {
      const res = await toolPOST(jsonReq({ ...bad, locale: "en" }));
      expect(res.status).toBe(400);
    }
  });

  it("400 on malformed JSON", async () => {
    const req = new Request("http://localhost/api/voice/live-tool", { method: "POST", body: "not json" });
    expect((await toolPOST(req)).status).toBe(400);
  });
});

describe("law-library tools (RAG) on /api/voice/live-tool", () => {
  const article = {
    lawName: "قانون العمل الإماراتي",
    articleNumber: "المادة 32",
    title: null,
    content: "نص المادة ".repeat(300),
    status: "in_force",
  };

  function lawReq(body: unknown, cookie?: string): Request {
    return new Request("http://localhost/api/voice/live-tool", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
  }
  const search = { name: "search_uae_law", args: { query: "إنهاء العقد" }, locale: "ar" };

  function cookieFrom(res: Response): string {
    const sc = res.headers.get("set-cookie") ?? "";
    return sc.split(";")[0];
  }

  beforeEach(() => {
    process.env.VOICE_LAW_TOOLS = "on";
    process.env.JWT_SECRET = "x".repeat(40);
    lawMock.searchLegislation.mockReset().mockResolvedValue({ ok: true, value: [article], error: null });
    lawMock.getProvision.mockReset().mockResolvedValue({ ok: true, value: { ...article, amendedBy: null, supersededBy: null }, error: null });
  });

  it("anonymous: returns results, clipped, and counts down the free lookups", async () => {
    const res = await toolPOST(lawReq(search));
    const data = await res.json();
    expect(data.kind).toBe("law");
    expect(data.found).toBe(true);
    expect(data.results[0].law).toBe("قانون العمل الإماراتي");
    expect(data.results[0].text.length).toBeLessThanOrEqual(901);
    expect(data.remainingFree).toBe(FREE_LAW_LOOKUPS - 1);
    expect(res.headers.get("set-cookie")).toContain("wk_law_free=");
    expect(lawMock.searchLegislation).toHaveBeenCalledWith("إنهاء العقد", { limit: 3, lawType: undefined });
  });

  it("anonymous: 3 lookups allowed, the 4th requires sign-in (and does not hit the library)", async () => {
    let cookie: string | undefined;
    for (let i = 0; i < FREE_LAW_LOOKUPS; i++) {
      const res = await toolPOST(lawReq(search, cookie));
      expect((await res.json()).loginRequired).toBeUndefined();
      cookie = cookieFrom(res);
    }
    lawMock.searchLegislation.mockClear();
    const res = await toolPOST(lawReq(search, cookie));
    const data = await res.json();
    expect(data).toMatchObject({ kind: "law", loginRequired: true, remainingFree: 0 });
    expect(lawMock.searchLegislation).not.toHaveBeenCalled();
  });

  it("anonymous: a tampered or forged cookie grants nothing", async () => {
    const res = await toolPOST(lawReq(search, "wk_law_free=0.forgedsignature"));
    expect((await res.json()).loginRequired).toBe(true);
  });

  it("signed-in users are not limited by the free allowance", async () => {
    authMock.verifySession.mockResolvedValue({ id: "user-1" });
    const exhausted = "wk_law_free=3.forged";
    const res = await toolPOST(lawReq(search, exhausted));
    const data = await res.json();
    expect(data.loginRequired).toBeUndefined();
    expect(data.found).toBe(true);
    expect(data.remainingFree).toBeNull();
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("get_uae_article fetches one provision", async () => {
    const res = await toolPOST(lawReq({ name: "get_uae_article", args: { lawName: "قانون العمل الإماراتي", articleNumber: "32" }, locale: "ar" }));
    const data = await res.json();
    expect(data.results).toHaveLength(1);
    expect(lawMock.getProvision).toHaveBeenCalledWith("قانون العمل الإماراتي", "32");
  });

  it("not found is reported honestly (found:false)", async () => {
    lawMock.searchLegislation.mockResolvedValue({ ok: true, value: [], error: null });
    const data = await (await toolPOST(lawReq(search))).json();
    expect(data.found).toBe(false);
    expect(data.results).toEqual([]);
  });

  it("invalid law-tool calls are 400 and never burn a free lookup", async () => {
    for (const bad of [
      { name: "search_uae_law", args: {} },
      { name: "search_uae_law", args: { query: "ok", lawType: "pirates" } },
      { name: "get_uae_article", args: { lawName: "قانون العمل" } },
    ]) {
      const res = await toolPOST(lawReq({ ...bad, locale: "ar" }));
      expect(res.status).toBe(400);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("library failure is reported without consuming trust (error field)", async () => {
    lawMock.searchLegislation.mockResolvedValue({ ok: false, value: null, error: new Error("db") });
    const data = await (await toolPOST(lawReq(search))).json();
    expect(data.error).toBe("library_unavailable");
  });
});

describe("VOICE_LAW_TOOLS off: /api/voice/live-tool rejects law tools", () => {
  beforeEach(() => {
    delete process.env.VOICE_LAW_TOOLS;
    lawMock.searchLegislation.mockReset().mockResolvedValue({ ok: true, value: [], error: null });
    lawMock.getProvision.mockReset().mockResolvedValue({ ok: true, value: null, error: null });
  });

  it("403 law_tools_disabled for search_uae_law, library untouched", async () => {
    const res = await toolPOST(
      jsonReq({ name: "search_uae_law", args: { query: "إنهاء العقد" }, locale: "ar" }),
    );
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toBe("law_tools_disabled");
    expect(data.detail).toMatch(/not enabled/i);
    expect(lawMock.searchLegislation).not.toHaveBeenCalled();
  });

  it("403 law_tools_disabled for get_uae_article, library untouched", async () => {
    const res = await toolPOST(
      jsonReq({
        name: "get_uae_article",
        args: { lawName: "قانون العمل الإماراتي", articleNumber: "32" },
        locale: "ar",
      }),
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("law_tools_disabled");
    expect(lawMock.getProvision).not.toHaveBeenCalled();
  });

  it("also rejects when VOICE_LAW_TOOLS is set to a non-on value", async () => {
    process.env.VOICE_LAW_TOOLS = "true";
    const res = await toolPOST(
      jsonReq({ name: "search_uae_law", args: { query: "إنهاء العقد" }, locale: "ar" }),
    );
    expect(res.status).toBe(403);
    expect(lawMock.searchLegislation).not.toHaveBeenCalled();
  });

  it("concierge tools still work while law tools are off", async () => {
    const res = await toolPOST(
      jsonReq({ name: "filter_legal_services", args: { kind: "lawyers", practiceArea: "labor" }, locale: "en" }),
    );
    expect(res.status).toBe(200);
    const { turn } = await res.json();
    expect(turn.locale).toBe("en");
  });
});
