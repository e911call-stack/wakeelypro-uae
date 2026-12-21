import { NextResponse } from "next/server";
import { resolveSttProvider, resolveTtsPlan } from "@/lib/voice-server";
import { getQuotaSnapshot } from "@/lib/quota-monitor";

/**
 * GET /api/voice/status — tells the client which server-side voice engines
 * are configured. Exposes provider NAMES only (never key material):
 *   { "stt": "openai" | "groq" | "gemini" | null,
 *     "tts": "openai" | "elevenlabs" | "azure" | "gemini" | null,
 *     "zai": boolean,            // bundled preview neural voice (English only)
 *     "ttsLocales": ["ar","en"], // which languages the server can voice
 *     "quota": { exhaustedLastHour, lastEvent, lastEventAt } }
 * null/[] means "not configured for that direction/locale" → the UI uses the
 * browser's built-in engines for it.
 *
 * Env providers cover both locales; the bundled z-ai preview voice speaks
 * English only, so a preview without env keys reports ttsLocales:["en"] and
 * Arabic keeps using the (female-preferred) browser voices.
 *
 * The "quota" field surfaces Gemini rate-limit exhaustion recorded by
 * lib/quota-monitor.ts (per-instance, 1-hour window) so ops can see quota
 * pressure without touching logs.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const env = process.env as unknown as Record<string, string | undefined>;
  const plan = await resolveTtsPlan(env);
  return NextResponse.json(
    {
      stt: resolveSttProvider(env),
      tts: plan.envProvider,
      zai: plan.zai,
      ttsLocales: plan.ttsLocales,
      quota: getQuotaSnapshot(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
