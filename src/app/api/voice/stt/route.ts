import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifySessionStrict } from "@/lib/session-server";
import {
  VoiceError,
  VOICE_LIMITS,
  resolveSttProvider,
  sanitizeTranscript,
  transcribeWithProvider,
  validateAudioUpload,
} from "@/lib/voice-server";

/**
 * POST /api/voice/stt — server-side speech-to-text.
 *
 * Accepts multipart/form-data:
 *   audio  — the recording (webm/opus from MediaRecorder, mp4 from Safari, …)
 *   locale — "ar" (default) | "en"
 *
 * Returns { text } or { error: code } with an appropriate status. Audio is
 * proxied to the configured provider (OpenAI/Groq Whisper, or Gemini — the
 * zero-config default) and is never persisted: it lives only for the
 * duration of the upstream request.
 *
 * SECURITY FIX (audit C3) kept, with the same refinement /api/voice/tts got:
 * the concierge lives on PUBLIC pages, and requiring a session meant every
 * anonymous visitor who tapped the mic recorded audio, uploaded it, and got
 * a 401 that surfaced as the generic "mic isn't working" notice. Anonymous
 * visitors are now served too, at HALVED limits keyed on their IP (Vercel
 * x-forwarded-for) with failOpen:false so a limiter outage still denies
 * rather than free-runs. Signed-in users keep the full session-keyed budget.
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
    if (e.attempts?.length) body.attempts = e.attempts;
    return NextResponse.json(body, { status: e.httpStatus });
  }
  console.error("[voice] stt unexpected error:", e instanceof Error ? e.message : String(e));
  return NextResponse.json({ error: "provider_error" }, { status: 502 });
}

export async function POST(req: Request) {
  const session = await verifySessionStrict();
  const denied = await enforceRateLimit(req, {
    bucket: "voice-stt",
    identity: session?.id, // undefined → client IP identity
    perMinute: session ? 10 : 5,
    perHour: session ? 80 : 30,
    // Voice is a convenience feature, but the per-IP fallback under
    // Upstash outage was the wrong default — it lets an attacker on a
    // rotating-IP botnet bypass the limiter entirely. Fail closed instead;
    // the assistant degrades gracefully to text input.
    failOpen: false,
  });
  if (denied) return denied;

  const env = process.env as unknown as Record<string, string | undefined>;
  const provider = resolveSttProvider(env);
  if (!provider) {
    return NextResponse.json({ error: "voice_not_configured" }, { status: 503 });
  }

  // Audit fix (§5.3): reject oversized bodies BEFORE buffering them into a
  // FormData (mirrors /api/analyze's pre-parse guard).
  const declaredLen = parseInt(req.headers.get("content-length") ?? "0", 10);
  if (declaredLen > VOICE_LIMITS.maxAudioBytes + 8192) {
    return NextResponse.json({ error: "audio_too_large" }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const upload = form.get("audio");
  const isUpload =
    !!upload &&
    typeof upload === "object" &&
    "arrayBuffer" in upload &&
    "size" in upload &&
    typeof (upload as { size?: unknown }).size === "number";
  if (!isUpload) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const file = upload as File;

  const localeRaw = String(form.get("locale") ?? "ar");
  const locale = (LOCALES.has(localeRaw) ? localeRaw : "ar") as "ar" | "en";

  try {
    // Audit fix (§5.3): magic-byte sniffing — read the container signature
    // and require a known audio/video header (client MIME is spoofable).
    const headBuf = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    validateAudioUpload({ size: file.size, type: file.type ?? "" }, headBuf);
    const text = await transcribeWithProvider({
      provider,
      audio: file,
      fileName: file.name || (file.type?.includes("mp4") ? "speech.mp4" : "speech.webm"),
      locale,
      env,
    });
    return NextResponse.json({ text: sanitizeTranscript(text) });
  } catch (e) {
    return errorResponse(e);
  }
}
