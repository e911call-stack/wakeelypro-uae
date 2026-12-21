import "server-only";
import { recordQuotaExhaustion } from "@/lib/quota-monitor";
import { chunkSpeechText } from "./assistant";
import { loadZaiClient } from "./zai-client";

/**
 * Server-side voice pipeline (voice v3) — the "guaranteed" fix for mic/voice.
 *
 * WHY: the browser's built-in speech engines (Web Speech API) are device-
 * dependent: Firefox and Brave block Google's speech servers entirely, and
 * devices without an Arabic neural voice fall back to robotic TTS. No client
 * code can fix that. This module moves BOTH directions of voice to the server:
 *
 *   STT:  browser records audio (MediaRecorder) → POST /api/voice/stt →
 *         Whisper (OpenAI or Groq) or Gemini → text
 *   TTS:  reply text → POST /api/voice/tts → neural voice (OpenAI,
 *         ElevenLabs, Azure incl. real UAE ar-AE voices, or Gemini)
 *         → mp3 / wav
 *
 * GEMINI needs NO extra setup: the site already carries a GEMINI_API_KEY on
 * Vercel for AI analysis, so voice works out of the box and upgrades
 * automatically to OpenAI/Groq/ElevenLabs/Azure the day their keys are added.
 *
 * When no provider keys are configured, the routes report "not configured"
 * (503) and the UI transparently falls back to the browser engines, so the
 * site keeps working before the owner adds a key.
 *
 * Security notes:
 * - Provider keys never reach the client; the status route only exposes
 *   provider NAMES (booleans + which engine), never values.
 * - Requests are size/length limited and rate limited at the route level.
 * - Nothing audio or transcript-related is logged — only status codes.
 * - All upstream calls are pure functions of (input, env, fetchImpl) so they
 *   are unit-testable without network or secrets.
 */

export type VoiceSttProvider = "openai" | "groq" | "gemini";
export type VoiceTtsProvider = "openai" | "elevenlabs" | "azure" | "gemini";
export type VoiceEnv = Record<string, string | undefined>;
export type VoiceLocale = "ar" | "en";

export const VOICE_LIMITS = {
  /** ~10MB is generous: 12s of opus audio is well under 1MB. */
  maxAudioBytes: 10 * 1024 * 1024,
  /** Assistant replies are short; the Listen button may repeat longer ones. */
  maxTtsChars: 1200,
  /** Whisper transcripts are trimmed before they touch chat logic. */
  maxTranscriptChars: 600,
  /** Upstream call timeout in ms. */
  timeoutMs: 20_000,
} as const;

export type VoiceErrorCode =
  | "voice_not_configured"
  | "invalid_request"
  | "audio_too_large"
  | "unsupported_media_type"
  | "text_too_long"
  | "provider_auth"
  | "provider_rate_limited"
  | "provider_timeout"
  | "provider_unreachable"
  | "provider_error"
  | "empty_result";

export class VoiceError extends Error {
  constructor(
    public readonly code: VoiceErrorCode,
    public readonly httpStatus: number,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "VoiceError";
  }
  /** Upstream HTTP status (set when a provider answered with a non-OK code). */
  upstreamStatus?: number;
  /** Provider's own short error reason (API metadata only — never user audio). */
  upstreamReason?: string;
  /** Per-model attempt summary when a candidate loop exhausted (no secrets). */
  attempts?: Array<{ model: string; status: number }>;
}

/* ── provider resolution ──────────────────────────────────────────────── */

function sttKeyFor(provider: VoiceSttProvider, env: VoiceEnv): string | undefined {
  if (provider === "openai") return env.OPENAI_API_KEY;
  if (provider === "groq") return env.GROQ_API_KEY;
  return env.GEMINI_API_KEY;
}

function ttsKeyFor(provider: VoiceTtsProvider, env: VoiceEnv): string | undefined {
  switch (provider) {
    case "openai":
      return env.OPENAI_API_KEY;
    case "elevenlabs":
      return env.ELEVENLABS_API_KEY;
    case "azure":
      return env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION ? env.AZURE_SPEECH_KEY : undefined;
    case "gemini":
      return env.GEMINI_API_KEY;
  }
}

/**
 * Which STT engine to use. Auto order: OpenAI → Groq → Gemini (all three are
 * strong Arabic transcribers; the earlier ones win only when their key is
 * present, while Gemini rides the key that Vercel already has). An explicit
 * VOICE_STT_PROVIDER overrides auto — but only if its key is present,
 * otherwise we silently fall back to auto/none (never half-configured).
 */
export function resolveSttProvider(env: VoiceEnv): VoiceSttProvider | null {
  const explicit = env.VOICE_STT_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === "none") return null;
    if (explicit === "openai" || explicit === "groq" || explicit === "gemini") {
      return sttKeyFor(explicit, env) ? explicit : null;
    }
    return null; // unknown value → treat as off rather than guessing
  }
  if (env.OPENAI_API_KEY) return "openai";
  if (env.GROQ_API_KEY) return "groq";
  if (env.GEMINI_API_KEY) return "gemini";
  return null;
}

/**
 * Which TTS engine to use. Auto order: ElevenLabs (best Arabic voice
 * quality) → OpenAI (one key covers both directions) → Azure (real UAE
 * ar-AE neural voices) → Gemini (zero-config default). VOICE_TTS_PROVIDER
 * overrides, same rules as STT.
 */
export function resolveTtsProvider(env: VoiceEnv): VoiceTtsProvider | null {
  const explicit = env.VOICE_TTS_PROVIDER?.trim().toLowerCase();
  if (explicit) {
    if (explicit === "none") return null;
    if (explicit === "openai" || explicit === "elevenlabs" || explicit === "azure" || explicit === "gemini") {
      return ttsKeyFor(explicit, env) ? explicit : null;
    }
    return null;
  }
  if (env.ELEVENLABS_API_KEY) return "elevenlabs";
  if (env.OPENAI_API_KEY) return "openai";
  if (env.AZURE_SPEECH_KEY && env.AZURE_SPEECH_REGION) return "azure";
  if (env.GEMINI_API_KEY) return "gemini";
  return null;
}

/** What the server can synthesize, per direction. */
export interface VoiceTtsPlan {
  /** Multilingual provider from env keys (covers BOTH locales). */
  envProvider: VoiceTtsProvider | null;
  /** True when the bundled preview neural voice (z-ai) is usable — English
   *  only; its voices cannot speak Arabic. */
  zai: boolean;
  /** Locales the server can voice; [] → the browser engines take over. */
  ttsLocales: VoiceLocale[];
}

/**
 * Async, per-locale TTS resolution. Env providers are multilingual; the
 * bundled z-ai preview voice covers English only. Calls are answered with
 * the same provider choice the tts route will make, so the client's status
 * probe and the synthesis route never disagree.
 */
export async function resolveTtsPlan(env: VoiceEnv): Promise<VoiceTtsPlan> {
  const envProvider = resolveTtsProvider(env);
  if (envProvider) return { envProvider, zai: false, ttsLocales: ["ar", "en"] };
  const zai = Boolean(await loadZaiClient());
  return { envProvider: null, zai, ttsLocales: zai ? ["en"] : [] };
}

/* ── input validation ─────────────────────────────────────────────────── */

/** Magic-byte signatures of audio/video containers the STT providers accept. */
function looksLikeAudio(bytes: Uint8Array): boolean {
  const startsWith = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  // WebM / Matroska (EBML)
  if (startsWith(0x1a, 0x45, 0xdf, 0xa3)) return true;
  // MP4 / M4A / MOV: 'ftyp' at offset 4
  if (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) return true;
  // OGG ('OggS')
  if (startsWith(0x4f, 0x67, 0x67, 0x53)) return true;
  // MP3 ('ID3' tag or MPEG frame sync 0xFFEx)
  if (startsWith(0x49, 0x44, 0x33)) return true;
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return true;
  // WAV ('RIFF')
  if (startsWith(0x52, 0x49, 0x46, 0x46)) return true;
  return false;
}

/** Throws a VoiceError when an uploaded recording is unusable. */
export function validateAudioUpload(
  file: { size: number; type: string },
  leadingBytes?: Uint8Array,
): void {
  if (file.size > VOICE_LIMITS.maxAudioBytes) {
    throw new VoiceError("audio_too_large", 413);
  }
  if (file.size === 0) {
    throw new VoiceError("invalid_request", 400, "empty audio");
  }
  // Some browsers report "" for opus-in-webm; accept that and let the
  // provider decide. Anything that is clearly NOT audio/video is rejected.
  const type = (file.type ?? "").toLowerCase();
  if (
    type &&
    !type.startsWith("audio/") &&
    !type.startsWith("video/") &&
    type !== "application/octet-stream"
  ) {
    throw new VoiceError("unsupported_media_type", 415);
  }
  // Audit fix (§5.3): sniff the container signature — the client-supplied
  // Content-Type is trivially spoofable, and the old check happily proxied
  // ANY octet-stream payload to the paid provider. When the caller supplies
  // the file's leading bytes, they must match a known audio/video container.
  if (leadingBytes && leadingBytes.length >= 12 && !looksLikeAudio(leadingBytes)) {
    throw new VoiceError("unsupported_media_type", 415, "signature_mismatch");
  }
}

/** Normalizes TTS input; throws when empty or too long. */
export function validateTtsText(raw: string): string {
  // Strip control chars (keep newlines/tabs) before measuring.
  const text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
  if (!text) throw new VoiceError("invalid_request", 400, "empty text");
  if (text.length > VOICE_LIMITS.maxTtsChars) {
    throw new VoiceError("text_too_long", 413);
  }
  return text;
}

/** Normalizes a transcript before it enters the chat pipeline. */
export function sanitizeTranscript(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, VOICE_LIMITS.maxTranscriptChars);
}

/* ── Azure SSML helpers ───────────────────────────────────────────────── */

/** Default Azure neural voices — real UAE Arabic for ar. */
export function azureVoiceName(locale: VoiceLocale, env: VoiceEnv): string {
  return env.AZURE_TTS_VOICE?.trim() || (locale === "ar" ? "ar-AE-FatimaNeural" : "en-US-JennyNeural");
}

export function escapeSsml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildAzureSsml(text: string, locale: VoiceLocale, env: VoiceEnv): string {
  const lang = locale === "ar" ? "ar-AE" : "en-US";
  const voice = escapeSsml(azureVoiceName(locale, env));
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${lang}">` +
    `<voice name="${voice}">${escapeSsml(text)}</voice></speak>`
  );
}

/* ── Gemini (zero-config default) helpers ────────────────────────────── */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** Whisper vocabulary hint (bias only, never forces a language). */
const WHISPER_BIAS_PROMPT = "مرحباً، أريد استشارة قانونية عن الإيجار والعمل وحماية المستهلك. Hello, I have a legal question.";

/** Verbatim-transcription prompt — dialect-friendly, no commentary. */
const GEMINI_STT_PROMPT =
  "Transcribe the speech in this recording verbatim, in the language actually " +
  "spoken. The speaker may use UAE/Levantine Arabic or English; never translate. Reply with ONLY the " +
  "transcript text — no labels, no quotes, no explanations, no markdown.";

/**
 * Ranks discovered Gemini model names for transcription use: alias names
 * first (they always track the current model), then highest version, then
 * flash before pro (latency). Excludes non-text/specialty models.
 */
export function rankGeminiSttModels(names: string[]): string[] {
  const bad = /tts|embedding|imagen|veo|aqa|image|audio|native|live|computer|robotics|gemma/;
  const versionOf = (n: string): number => {
    const m = /(\d+(?:\.\d+)+|\d+)/.exec(n);
    return m ? parseFloat(m[1]) : 0;
  };
  const score = (n: string): number => {
    let s = versionOf(n) * 10;
    if (/latest$/.test(n)) s += 100; // alias: never retired
    if (n.includes("flash")) s += 5; // prefer flash (latency) over pro
    if (n.includes("lite")) s -= 1; // lite is fine but slightly weaker
    return s;
  };
  return Array.from(new Set(names))
    .filter((n) => n.startsWith("gemini") && !bad.test(n))
    .sort((a, b) => score(b) - score(a));
}

/** 1-hour in-process cache so discovery costs one ListModels call at most. */
let geminiSttModelCache: { models: string[]; at: number } | null = null;

/**
 * The model that last served a successful transcription on this instance.
 * Tried first so warm instances skip retired/overloaded candidates entirely
 * (turns the ~13s cold path into a single ~2-4s call).
 */
let geminiWorkingSttModel: string | null = null;

/** @internal test-only: clears per-instance model memory between tests. */
export function __resetGeminiSttModelMemoryForTests(): void {
  geminiWorkingSttModel = null;
  geminiSttModelCache = null;
}

/**
 * Asks Google which models the key can actually use right now (server-side
 * only — the key never leaves the process) and returns transcribable Gemini
 * models, best first. Empty list when discovery itself fails.
 */
async function discoverGeminiSttModels(
  key: string,
  fetchImpl: FetchLike,
  signal: AbortSignal,
): Promise<string[]> {
  if (geminiSttModelCache && Date.now() - geminiSttModelCache.at < 3_600_000) {
    return geminiSttModelCache.models;
  }
  try {
    const res = await fetchImpl(`${GEMINI_BASE}?pageSize=200`, {
      headers: { "x-goog-api-key": key },
      signal,
    });
    if (!res.ok) {
      console.error(`[voice] stt(gemini) ListModels status ${res.status}`);
      return [];
    }
    const json = (await res.json()) as {
      models?: Array<{
        name?: string;
        supportedGenerationMethods?: string[];
        supportedActions?: string[];
      }>;
    };
    const names = (json.models ?? [])
      .filter(
        (m) =>
          (m.supportedGenerationMethods ?? m.supportedActions ?? []).includes("generateContent"),
      )
      .map((m) => (m.name ?? "").replace(/^models\//, ""))
      .filter(Boolean);
    const ranked = rankGeminiSttModels(names);
    geminiSttModelCache = { models: ranked, at: Date.now() };
    console.error(
      `[voice] stt(gemini) discovered ${ranked.length} candidate models: ${ranked.slice(0, 6).join(", ")}`,
    );
    return ranked;
  } catch {
    return []; // discovery is best-effort; static candidates already failed
  }
}

/**
 * Maps a browser MediaRecorder mimetype to a Gemini-acceptable audio mime.
 * Strips codec parameters ("audio/webm;codecs=opus" → "audio/webm") and
 * normalizes stray video containers to their audio counterpart.
 */
export function geminiAudioMime(rawType: string): string {
  const base = (rawType || "").split(";")[0].trim().toLowerCase();
  if (!base) return "audio/webm";
  if (base.startsWith("video/")) return base.replace("video/", "audio/");
  return base;
}

/** Extracts the concatenated text parts from a generateContent response. */
export function extractGeminiText(json: Record<string, unknown>): string {
  const candidates = json.candidates as Array<Record<string, unknown>> | undefined;
  const content = candidates?.[0]?.content as Record<string, unknown> | undefined;
  const parts = content?.parts as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

/** Pulls the inline base64 audio out of a Gemini TTS response (if any). */
function extractGeminiAudio(
  json: Record<string, unknown>,
): { data: string; mimeType: string } | null {
  const candidates = json.candidates as Array<Record<string, unknown>> | undefined;
  const content = candidates?.[0]?.content as Record<string, unknown> | undefined;
  const parts = content?.parts as Array<Record<string, unknown>> | undefined;
  if (!Array.isArray(parts)) return null;
  for (const p of parts) {
    const inline = (p?.inlineData ?? p?.inline_data) as Record<string, unknown> | undefined;
    const data = inline?.data;
    if (typeof data === "string" && data.length > 0) {
      const mimeType =
        typeof inline?.mimeType === "string"
          ? inline.mimeType
          : typeof inline?.mime_type === "string"
            ? inline.mime_type
            : "audio/L16;codec=pcm;rate=24000";
      return { data, mimeType };
    }
  }
  return null;
}

function parseGeminiSampleRate(mimeType: string): number {
  const m = /rate=(\d+)/i.exec(mimeType ?? "");
  return m ? parseInt(m[1], 10) : 24000;
}

/**
 * Wraps raw s16le PCM (what Gemini TTS returns) in a 44-byte RIFF/WAV header
 * so every browser can play it via <audio>/Audio() without extra libraries.
 */
export function pcmBase64ToWav(base64: string, sampleRate = 24000, channels = 1): ArrayBuffer {
  const pcm = Buffer.from(base64, "base64");
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;

  const out = new Uint8Array(44 + pcm.length);
  const view = new DataView(out.buffer);
  const ascii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[offset + i] = s.charCodeAt(i);
  };

  ascii(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // audio format = PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  ascii(36, "data");
  view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out.buffer;
}

/* ── upstream calls ───────────────────────────────────────────────────── */

type FetchLike = typeof fetch;

/**
 * Best-effort extraction of the provider's own error message from a non-OK
 * JSON response (e.g. Google: { error: { code, message, status } }). This is
 * API metadata — safe to log and to surface as a coarse reason slug; it never
 * contains user audio or transcript content.
 */
async function readUpstreamReason(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { error?: { message?: unknown; status?: unknown } };
    const msg = typeof body?.error?.message === "string" ? body.error.message : undefined;
    const stat = typeof body?.error?.status === "string" ? body.error.status : undefined;
    const short = msg ? msg.slice(0, 200) : undefined;
    if (short && stat) return `${stat}: ${short}`;
    return short ?? stat;
  } catch {
    return undefined; // body wasn't JSON — nothing useful to add
  }
}

function mapProviderStatus(status: number, what: string, reason?: string): VoiceError {
  // Log only the status + subsystem + the provider's short error reason.
  console.error(`[voice] ${what} upstream status ${status}${reason ? `: ${reason}` : ""}`);
  if (status === 429) {
    // Quota/rate-limit visibility — see lib/quota-monitor.ts.
    recordQuotaExhaustion(`${what} upstream 429${reason ? ` (${reason.slice(0, 120)})` : ""}`);
  }
  const err =
    status === 401 || status === 403
      ? new VoiceError("provider_auth", 502, `${what} rejected credentials`)
      : status === 429
        ? new VoiceError("provider_rate_limited", 429)
        : new VoiceError("provider_error", 502, `${what} failed with ${status}`);
  err.upstreamStatus = status;
  err.upstreamReason = reason;
  return err;
}

async function fetchJsonOrThrow(
  res: Response,
  what: string,
): Promise<Record<string, unknown>> {
  if (res.ok) return (await res.json()) as Record<string, unknown>;
  throw mapProviderStatus(res.status, what, await readUpstreamReason(res));
}

function abortControllerWithTimeout(timeoutMs: number): {
  signal: AbortSignal;
  done: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === "AbortError";
}

export interface TranscribeOptions {
  provider: VoiceSttProvider;
  audio: Blob;
  fileName: string;
  locale: VoiceLocale;
  env: VoiceEnv;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

/** Speech → text via Whisper (OpenAI or Groq; identical multipart APIs). */
export async function transcribeWithProvider(opts: TranscribeOptions): Promise<string> {
  const {
    provider,
    audio,
    fileName,
    locale,
    env,
    timeoutMs = VOICE_LIMITS.timeoutMs,
    fetchImpl = fetch,
  } = opts;

  const key = sttKeyFor(provider, env);
  if (!key) throw new VoiceError("voice_not_configured", 503);

  if (provider === "gemini") {
    return transcribeWithGemini({ audio, locale, env, key, timeoutMs, fetchImpl });
  }

  const endpoint =
    provider === "openai"
      ? "https://api.openai.com/v1/audio/transcriptions"
      : "https://api.groq.com/openai/v1/audio/transcriptions";
  const model =
    provider === "openai"
      ? env.OPENAI_STT_MODEL?.trim() || "whisper-1"
      : env.GROQ_STT_MODEL?.trim() || "whisper-large-v3-turbo";

  const upstream = new FormData();
  upstream.append("file", audio, fileName);
  upstream.append("model", model);
  // No forced `language`: the page language is not the speaker's language. A forced
  // "en" turned Arabic speech into random-script text. Whisper auto-detects, and the
  // Arabic prompt only biases vocabulary.
  upstream.append("prompt", WHISPER_BIAS_PROMPT);
  upstream.append("response_format", "json");

  const { signal, done } = abortControllerWithTimeout(timeoutMs);
  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: upstream,
      signal,
    });
  } catch (e) {
    if (isAbortError(e)) {
      throw new VoiceError("provider_timeout", 504, "transcription timed out");
    }
    console.error("[voice] stt network error");
    throw new VoiceError("provider_unreachable", 502, "transcription request failed");
  } finally {
    done();
  }

  const json = await fetchJsonOrThrow(res, "stt");
  const text = typeof json.text === "string" ? json.text : "";
  if (!text.trim()) throw new VoiceError("empty_result", 502, "provider returned no speech");
  return sanitizeTranscript(text);
}

/** Speech → text via Gemini generateContent with inline base64 audio. */
async function transcribeWithGemini(opts: {
  audio: Blob;
  locale: VoiceLocale;
  env: VoiceEnv;
  key: string;
  timeoutMs: number;
  fetchImpl: FetchLike;
}): Promise<string> {
  const { audio, env, key, timeoutMs, fetchImpl } = opts;

  const buf = Buffer.from(await audio.arrayBuffer());
  // Field casing matters: camelCase (inlineData/mimeType) matches the shape
  // the @google SDK and our working TTS call use against this same endpoint.
  const body = {
    contents: [
      {
        parts: [
          { inlineData: { mimeType: geminiAudioMime(audio.type), data: buf.toString("base64") } },
          { text: GEMINI_STT_PROMPT },
        ],
      },
    ],
  };

  // Google retires model names over time (gemini-2.0-flash → 3.x) and some
  // models sit at 503 "high demand" while others have capacity; try the
  // configured model first, then known-current fallbacks, skipping 404 and
  // 503 so a retirement or a capacity spike degrades to another working
  // model instead of dead silence.
  // Cold path optimization: with no remembered working model, ask Google
  // first which models are live (cached 1h in-process, ~0.7s once) and lead
  // with the top discoveries — skipping the doomed walk over retired/
  // overloaded static names entirely.
  const staticCandidates = Array.from(
    new Set(
      [
        geminiWorkingSttModel ?? undefined,
        env.GEMINI_STT_MODEL?.trim(),
        "gemini-3.8-flash",
        "gemini-3.8-flash-lite",
        "gemini-2.5-flash",
      ].filter((m): m is string => Boolean(m)),
    ),
  );
  let modelCandidates = staticCandidates;

  const { signal, done } = abortControllerWithTimeout(timeoutMs);
  if (!geminiWorkingSttModel && !env.GEMINI_STT_MODEL?.trim()) {
    const discovered = await discoverGeminiSttModels(key, fetchImpl, signal);
    if (discovered.length > 0) {
      modelCandidates = Array.from(new Set([...discovered.slice(0, 2), ...staticCandidates]));
    }
  }
  const sleep = (ms: number) =>
    new Promise<void>((r) => setTimeout(r, ms));

  const attempts: Array<{ model: string; status: number }> = [];
  const attempted = new Set<string>();
  try {
    for (const model of modelCandidates) {
      attempted.add(model);
      // One brief same-model retry on 503: "high demand" is usually a
      // transient capacity spike, not a permanent state.
      for (let attempt = 0; attempt < 2; attempt++) {
        let res: Response;
        try {
          res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
            method: "POST",
            headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal,
          });
        } catch (e) {
          if (isAbortError(e)) {
            throw new VoiceError("provider_timeout", 504, "transcription timed out");
          }
          console.error("[voice] stt network error");
          throw new VoiceError("provider_unreachable", 502, "transcription request failed");
        }
        if (res.ok) {
          const json = (await res.json()) as Record<string, unknown>;
          const text = extractGeminiText(json);
          if (!text.trim()) {
            throw new VoiceError("empty_result", 502, "provider returned no speech");
          }
          geminiWorkingSttModel = model; // warm start for the next call
          return sanitizeTranscript(text);
        }
        const status = res.status;
        // 404 = model retired/unknown → next candidate.
        if (status === 404) {
          if (geminiWorkingSttModel === model) geminiWorkingSttModel = null;
          attempts.push({ model, status });
          break;
        }
        // 503 = at capacity → one quick retry, then next candidate.
        if (status === 503) {
          attempts.push({ model, status });
          if (attempt === 0 && !signal.aborted) {
            await sleep(700);
            continue;
          }
          break;
        }
        // 429 = this model's quota is spent; other models have their own
        // quota pools → move on immediately (sleeping won't help).
        if (status === 429) {
          attempts.push({ model, status });
          break;
        }
        // Anything else is a real request/problem — surface it.
        throw mapProviderStatus(status, "stt(gemini)", await readUpstreamReason(res));
      }
    }
    // Static candidates all failed → ask Google what this key can use right
    // now and try the newest live models (handles retirements AND capacity
    // differences between generations without another code deploy).
    const discovered = await discoverGeminiSttModels(key, fetchImpl, signal);
    for (const model of discovered.slice(0, 4)) {
      if (attempted.has(model)) continue; // already tried above
      try {
        const res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
          method: "POST",
          headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        });
        if (res.ok) {
          const json = (await res.json()) as Record<string, unknown>;
          const text = extractGeminiText(json);
          if (text.trim()) return sanitizeTranscript(text);
          attempts.push({ model, status: 200 });
          continue; // empty → try the next discovered model
        }
        attempts.push({ model, status: res.status });
        if (res.status === 404 || res.status === 503) continue;
        throw mapProviderStatus(res.status, "stt(gemini)", await readUpstreamReason(res));
      } catch (e) {
        if (e instanceof VoiceError) throw e;
        if (isAbortError(e)) {
          throw new VoiceError("provider_timeout", 504, "transcription timed out");
        }
        throw new VoiceError("provider_unreachable", 502, "transcription request failed");
      }
    }
    console.error(`[voice] stt(gemini) exhausted candidates: ${JSON.stringify(attempts)}`);
    const last = attempts.at(-1)?.status;
    if (last === 429) {
      // Every STT candidate model hit its quota pool — the voice feature is
      // effectively down until quota resets. Make this visible.
      recordQuotaExhaustion(`voice:stt(gemini) all ${attempts.length} candidate models quota-limited`);
    }
    const exhausted =
      last === 429
        ? new VoiceError("provider_rate_limited", 429, "all gemini stt models quota-limited")
        : new VoiceError("provider_error", 502, "no gemini stt model available");
    exhausted.attempts = attempts;
    throw exhausted;
  } finally {
    done();
  }
}

export interface SynthesizeOptions {
  provider: VoiceTtsProvider;
  text: string;
  locale: VoiceLocale;
  env: VoiceEnv;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
}

export interface SynthesisResult {
  audio: ArrayBuffer;
  contentType: string;
}

/** Text → neural mp3 via OpenAI / ElevenLabs / Azure. */
export async function synthesizeWithProvider(
  opts: SynthesizeOptions,
): Promise<SynthesisResult> {
  const {
    provider,
    text,
    locale,
    env,
    timeoutMs = VOICE_LIMITS.timeoutMs,
    fetchImpl = fetch,
  } = opts;

  const { signal, done } = abortControllerWithTimeout(timeoutMs);
  let res: Response;
  try {
    if (provider === "openai") {
      const key = env.OPENAI_API_KEY;
      if (!key) throw new VoiceError("voice_not_configured", 503);
      res = await fetchImpl("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts",
          voice: env.OPENAI_TTS_VOICE?.trim() || "shimmer",
          input: text,
          response_format: "mp3",
        }),
        signal,
      });
    } else if (provider === "elevenlabs") {
      const key = env.ELEVENLABS_API_KEY;
      if (!key) throw new VoiceError("voice_not_configured", 503);
      const voiceId = env.ELEVENLABS_VOICE_ID?.trim() || "21m00Tcm4TlvDq8ikWAM";
      res = await fetchImpl(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: "POST",
          headers: {
            "xi-api-key": key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text,
            model_id: env.ELEVENLABS_MODEL?.trim() || "eleven_multilingual_v2",
          }),
          signal,
        },
      );
    } else if (provider === "gemini") {
      const key = env.GEMINI_API_KEY;
      if (!key) throw new VoiceError("voice_not_configured", 503);
      const voiceName = env.GEMINI_TTS_VOICE?.trim() || "Aoede";
      // Style prompt: Gemini TTS delivery is controllable through a
      // natural-language preamble (documented prompt-based style control).
      // Without it the default delivery is slow and drawn out with long
      // inter-sentence pauses — exactly what users described as "robotic
      // and prolonged". GEMINI_TTS_STYLE="" disables the preamble.
      const stylePrompt =
        env.GEMINI_TTS_STYLE !== undefined
          ? env.GEMINI_TTS_STYLE
          : "Say warmly and clearly, at a natural, brisk conversational pace like a friendly professional assistant, without pausing between sentences. Say this: ";
      // GA name first, then the preview name it shipped under — first 404
      // falls through so the pipeline keeps working whichever exists today.
      const modelCandidates = Array.from(
        new Set(
          [
            env.GEMINI_TTS_MODEL?.trim(),
            "gemini-3.8-flash-tts",
            "gemini-2.5-flash-tts",
            "gemini-2.5-flash-preview-tts",
          ].filter(
            (m): m is string => Boolean(m),
          ),
        ),
      );

      const buildTtsBody = () =>
        JSON.stringify({
          contents: [{ parts: [{ text: stylePrompt + text }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
          },
        });
      const attempts: Array<{ model: string; status: number }> = [];

      for (const model of modelCandidates) {
        // One brief same-model retry on 503: "high demand" is usually transient.
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            res = await fetchImpl(`${GEMINI_BASE}/${model}:generateContent`, {
              method: "POST",
              headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
              body: buildTtsBody(),
              signal,
            });
          } catch (e) {
            if (e instanceof VoiceError) throw e;
            if (isAbortError(e)) {
              throw new VoiceError("provider_timeout", 504, "synthesis timed out");
            }
            console.error("[voice] tts network error");
            throw new VoiceError("provider_unreachable", 502, "synthesis request failed");
          }
          if (res.ok) {
            const json = (await res.json()) as Record<string, unknown>;
            const audio = extractGeminiAudio(json);
            if (!audio) {
              throw new VoiceError("empty_result", 502, "gemini returned no audio");
            }
            return {
              audio: pcmBase64ToWav(audio.data, parseGeminiSampleRate(audio.mimeType)),
              contentType: "audio/wav",
            } satisfies SynthesisResult;
          }
          const status = res.status;
          if (status === 404) {
            attempts.push({ model, status });
            break; // retired/unknown → next candidate
          }
          if (status === 503) {
            attempts.push({ model, status });
            if (attempt === 0 && !signal.aborted) {
              await new Promise<void>((r) => setTimeout(r, 700));
              continue; // one retry of the same model
            }
            break; // still at capacity → next candidate
          }
          if (status === 429) {
            attempts.push({ model, status });
            break; // this model's quota is spent → next candidate
          }
          throw mapProviderStatus(status, "tts(gemini)", await readUpstreamReason(res));
        }
      }
      console.error(`[voice] tts(gemini) exhausted candidates: ${JSON.stringify(attempts)}`);
      const last = attempts.at(-1)?.status;
      const exhausted =
        last === 429
          ? new VoiceError("provider_rate_limited", 429, "all gemini tts models quota-limited")
          : new VoiceError("provider_error", 502, "no gemini tts model available");
      exhausted.attempts = attempts;
      throw exhausted;
    } else {
      const key = env.AZURE_SPEECH_KEY;
      const region = env.AZURE_SPEECH_REGION;
      if (!key || !region) throw new VoiceError("voice_not_configured", 503);
      res = await fetchImpl(`https://${encodeURIComponent(region)}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
          "User-Agent": "wakeelypro",
        },
        body: buildAzureSsml(text, locale, env),
        signal,
      });
    }
  } catch (e) {
    if (e instanceof VoiceError) throw e;
    if (isAbortError(e)) {
      throw new VoiceError("provider_timeout", 504, "synthesis timed out");
    }
    console.error("[voice] tts network error");
    const unreachable = new VoiceError("provider_unreachable", 502, "synthesis request failed");
    throw unreachable;
  } finally {
    done();
  }

  if (!res.ok) throw mapProviderStatus(res.status, "tts");

  const audio = await res.arrayBuffer();
  if (audio.byteLength === 0) {
    throw new VoiceError("empty_result", 502, "provider returned no audio");
  }
  const contentType = res.headers.get("content-type") ?? "audio/mpeg";
  return { audio, contentType: contentType.startsWith("audio/") ? contentType : "audio/mpeg" };
}

/* ── bundled preview provider (z-ai neural voice, English only) ──────── */

/**
 * The bundled neural voice for the preview environment. "tongtong" is a
 * warm, natural FEMALE voice (the concierge persona) — verified by round-
 * trip: English synthesis transcribes back cleanly, while Arabic is NOT
 * supported by these voices (hence locale "en" only, see resolveTtsPlan).
 */
export const ZAI_TTS_DEFAULT_VOICE = "tongtong";

/** z-ai caps synthesis input at 1024 chars; 900 keeps a safety margin. */
const ZAI_TTS_CHUNK = 900;

interface ParsedWav {
  dataOffset: number;
  dataLength: number;
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
}

/** Locates the PCM payload + format of a RIFF/WAVE buffer (null if malformed). */
function parseWav(view: DataView): ParsedWav | null {
  const ascii = (o: number) => String.fromCharCode(view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2), view.getUint8(o + 3));
  if (view.byteLength < 44 || ascii(0) !== "RIFF" || ascii(8) !== "WAVE") return null;
  let offset = 12;
  let fmt: ParsedWav | null = null;
  let data: { dataOffset: number; dataLength: number } | null = null;
  while (offset + 8 <= view.byteLength) {
    const id = ascii(offset);
    const size = view.getUint32(offset + 4, true);
    if (id === "fmt ") {
      fmt = {
        dataOffset: 0,
        dataLength: 0,
        channels: view.getUint16(offset + 10, true),
        sampleRate: view.getUint32(offset + 12, true),
        bitsPerSample: view.getUint16(offset + 22, true),
      };
    } else if (id === "data") {
      data = { dataOffset: offset + 8, dataLength: Math.min(size, view.byteLength - offset - 8) };
    }
    if (fmt && data) break;
    // Chunks are word-aligned.
    offset += 8 + size + (size % 2);
  }
  if (!fmt || !data) return null;
  return { ...fmt, dataOffset: data.dataOffset, dataLength: data.dataLength };
}

/**
 * Concatenates WAV buffers of the SAME format into one WAV. If any buffer is
 * malformed or the formats disagree, the first buffer is returned unchanged
 * (playing part of the reply is better than playing nothing).
 */
export function mergeWavBuffers(buffers: ArrayBuffer[]): ArrayBuffer {
  if (buffers.length <= 1) return buffers[0] ?? new ArrayBuffer(0);
  const parsed = buffers.map((b) => parseWav(new DataView(b)));
  const first = parsed[0];
  const sameFormat = parsed.every(
    (p) =>
      p &&
      first &&
      p.sampleRate === first.sampleRate &&
      p.channels === first.channels &&
      p.bitsPerSample === first.bitsPerSample,
  );
  if (!first || !sameFormat) {
    console.error("[voice] tts(zai) merge skipped: wav format mismatch");
    return buffers[0];
  }
  const bytes = new Uint8Array(buffers.reduce((n, _, i) => n + parsed[i]!.dataLength, 0));
  let cursor = 0;
  for (let i = 0; i < buffers.length; i++) {
    bytes.set(new Uint8Array(buffers[i], parsed[i]!.dataOffset, parsed[i]!.dataLength), cursor);
    cursor += parsed[i]!.dataLength;
  }
  // Reuse the standard-PCM WAV writer used for Gemini output.
  return pcmBase64ToWav(Buffer.from(bytes).toString("base64"), first.sampleRate, first.channels);
}

export interface ZaiSynthesizeOptions {
  text: string;
  env?: VoiceEnv;
  /** Injectable for tests; defaults to the lazy shared client. */
  client?: import("./zai-client").ZaiClient | null;
}

/**
 * Text → natural neural wav via the bundled z-ai voice (English replies in
 * the preview environment; production uses the env provider chain). The
 * input cap (1024 chars) forces sentence-aware chunking with a WAV merge.
 */
export async function synthesizeWithZai(opts: ZaiSynthesizeOptions): Promise<SynthesisResult> {
  const client = opts.client !== undefined ? opts.client : await loadZaiClient();
  if (!client) throw new VoiceError("voice_not_configured", 503);

  const env = opts.env ?? {};
  const voice = env.ZAI_TTS_VOICE?.trim() || ZAI_TTS_DEFAULT_VOICE;
  const rawSpeed = Number(env.ZAI_TTS_SPEED ?? "1.05");
  const speed = Number.isFinite(rawSpeed) ? Math.min(2, Math.max(0.5, rawSpeed)) : 1.05;

  const chunks = chunkSpeechText(opts.text, ZAI_TTS_CHUNK);
  if (chunks.length === 0) throw new VoiceError("invalid_request", 400, "empty text");

  const parts: ArrayBuffer[] = [];
  for (const chunk of chunks) {
    let res: Response;
    try {
      res = await client.audio.tts.create({
        input: chunk,
        voice,
        speed,
        response_format: "wav",
        stream: false,
      });
    } catch {
      console.error("[voice] tts(zai) request failed");
      throw new VoiceError("provider_unreachable", 502, "synthesis request failed");
    }
    if (!res.ok) {
      console.error(`[voice] tts(zai) upstream status ${res.status}`);
      throw new VoiceError("provider_error", 502, `zai tts failed with ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0) {
      throw new VoiceError("empty_result", 502, "provider returned no audio");
    }
    parts.push(buf);
  }
  return { audio: mergeWavBuffers(parts), contentType: "audio/wav" };
}
