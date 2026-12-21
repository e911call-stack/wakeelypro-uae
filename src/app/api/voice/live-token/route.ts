import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifySessionStrict } from "@/lib/session-server";
import {
  LIVE_MODEL,
  LIVE_SESSION_MINUTES,
  LIVE_VOICE,
  buildLiveSystemInstruction,
  liveFunctionDeclarations,
} from "@/lib/voice-live/config";

/**
 * POST /api/voice/live-token  { locale: "ar" | "en" }
 *   -> { token, model, maxSeconds }
 *
 * Mints a ONE-USE, short-lived Gemini Live token. The persona, voice and tools
 * are locked into the token server-side, and the real GEMINI_API_KEY never
 * reaches the browser. Paid endpoint → rate limited (anonymous visitors get
 * tighter limits, keyed on IP); see failOpen note below.
 */
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "voice_not_configured" }, { status: 503 });
  }

  const session = await verifySessionStrict();
  const denied = await enforceRateLimit(req, {
    bucket: "voice-live-token",
    identity: session?.id,
    perMinute: session ? 4 : 3,
    perHour: session ? 30 : 12,
    // In production WITHOUT Upstash, fail-closed would answer 429 to EVERYONE
    // (the "too many calls" message on the very first tap). Degrade to
    // per-instance counting instead — the limits still apply, and a call is
    // hard-capped at LIVE_SESSION_MINUTES by the token itself.
    failOpen: true,
  });
  if (denied) return denied;

  let locale: "ar" | "en" = "ar";
  try {
    const body = (await req.json()) as { locale?: unknown };
    if (body.locale === "en") locale = "en";
  } catch {
    /* default ar */
  }

  try {
    const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1alpha" } });
    const now = Date.now();
    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime: new Date(now + LIVE_SESSION_MINUTES * 60_000).toISOString(),
        newSessionExpireTime: new Date(now + 60_000).toISOString(),
        liveConnectConstraints: {
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: buildLiveSystemInstruction(locale),
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: LIVE_VOICE } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [{ functionDeclarations: liveFunctionDeclarations() }],
          },
        },
      },
    });

    return NextResponse.json(
      { token: token.name, model: LIVE_MODEL, maxSeconds: LIVE_SESSION_MINUTES * 60 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("[voice] live-token failed:", e instanceof Error ? e.message : String(e));
    return NextResponse.json({ error: "provider_error" }, { status: 502 });
  }
}
