import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifySessionStrict } from "@/lib/session-server";
import {
  resolveTtsPlan,
  synthesizeWithProvider,
  synthesizeWithZai,
  validateTtsText,
  VoiceError,
} from "@/lib/voice-server";

/**
 * POST /api/voice/tts — server-side text-to-speech (neural voice).
 *
 * Accepts JSON: { text: string, locale?: "ar" | "en" }
 * Returns audio binary (audio/mpeg, audio/wav for the Gemini/z-ai engines)
 * played via a blob: URL, or { error: code }.
 *
 * Provider choice (same logic the status route reports, so the two never
 * disagree): an env provider (ElevenLabs → OpenAI → Azure → Gemini — all
 * multilingual, all female by default) when its key is configured; otherwise
 * the bundled preview neural voice (z-ai, English only) when available.
 *
 * SECURITY FIX (audit C3) kept, with a refinement: this endpoint proxies paid
 * synthesis calls, so it stays fail-closed rate limited — but the concierge
 * lives on PUBLIC pages, and requiring a session meant every anonymous
 * visitor heard the robotic browser fallback. Anonymous visitors are now
 * served too, at HALVED limits, keyed on their IP (Vercel x-forwarded-for)
 * with failOpen:false so a limiter outage still denies rather than free-runs.
 * Signed-in users keep the full session-keyed budget.
 */
export const dynamic = "force-dynamic";

const LOCALES = new Set(["ar", "en"]);

function errorResponse(e: unknown): NextResponse {
  if (e instanceof VoiceError) {
    // "upstream"/"reason" are coarse API metadata (HTTP status + provider's
    // short reason) — enough for the owner to diagnose, never user content.
    const body: Record<string, unknown> = { error: e.code };
    if (e.upstreamStatus) body.upstream = e.upstreamStatus;
    if (e.upstreamReason) body.reason = e.upstreamReason.slice(0, 200);
    return NextResponse.json(body, { status: e.httpStatus });
  }
  console.error("[voice] tts unexpected error:", e instanceof Error ? e.message : String(e));
  return NextResponse.json({ error: "provider_error" }, { status: 502 });
}

export async function POST(req: Request) {
  const session = await verifySessionStrict();
  const denied = await enforceRateLimit(req, {
    bucket: "voice-tts",
    identity: session?.id, // undefined → client IP identity
    perMinute: session ? 30 : 12,
    perHour: session ? 200 : 80,
    // Fail closed — a limiter outage must not become a free synthesis proxy.
    failOpen: false,
  });
  if (denied) return denied;

  let body: { text?: unknown; locale?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  if (typeof body.text !== "string") {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const locale = (LOCALES.has(String(body.locale)) ? String(body.locale) : "ar") as "ar" | "en";

  try {
    const text = validateTtsText(body.text);
    const env = process.env as unknown as Record<string, string | undefined>;
    const plan = await resolveTtsPlan(env);

    if (plan.envProvider) {
      const { audio, contentType } = await synthesizeWithProvider({
        provider: plan.envProvider,
        text,
        locale,
        env,
      });
      return audioResponse(audio, contentType);
    }
    if (plan.zai && locale === "en") {
      const { audio, contentType } = await synthesizeWithZai({ text, env });
      return audioResponse(audio, contentType);
    }
    return NextResponse.json({ error: "voice_not_configured" }, { status: 503 });
  } catch (e) {
    return errorResponse(e);
  }
}

function audioResponse(audio: ArrayBuffer, contentType: string): NextResponse {
  return new NextResponse(audio, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    },
  });
}
