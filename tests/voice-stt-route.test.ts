import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * POST /api/voice/stt — anonymous access regression tests.
 *
 * The concierge widget lives on PUBLIC pages. The TTS route got its
 * anonymous-visitor fix first; this file pins the same contract for the STT
 * route after a real-world report: an anonymous visitor tapped the mic, the
 * widget recorded and uploaded the audio, the route answered 401
 * "unauthorized", and the client surfaced the generic
 * "تعذّر استخدام الميكروفون الآن — يمكنك الكتابة بدلاً من التحدث" notice —
 * which reads as "your mic is broken" when the mic was never the problem.
 */

const authMock = vi.hoisted(() => ({ verifySession: vi.fn() }));
const rlMock = vi.hoisted(() => ({ enforceRateLimit: vi.fn() }));
const vsMock = vi.hoisted(() => ({
  resolveSttProvider: vi.fn(),
  transcribeWithProvider: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ verifySession: authMock.verifySession }));
// verifySessionStrict re-reads the live user; give it an active, non-revoked CITIZEN.
vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: vi.fn(async () => ({ role: "CITIZEN", sessionVersion: 0, revokedAt: null, twoFactorEnabled: false })) } },
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: rlMock.enforceRateLimit }));
// Keep the real pure helpers (VoiceError, validateAudioUpload, sanitize…),
// stub only the provider-touching functions — no network, no keys.
vi.mock("@/lib/voice-server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/voice-server")>();
  return { ...actual, ...vsMock };
});

import { POST } from "../src/app/api/voice/stt/route";
import { NextRequest } from "next/server";

/** Minimal 44-byte RIFF/WAVE header + filler payload — passes the
 *  magic-byte sniff exactly like a real browser recording would. */
function audioFile(name = "speech.webm", type = "audio/webm", filler = 1600): File {
  const header = new Uint8Array(44);
  const dv = new DataView(header.buffer);
  header.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  dv.setUint32(4, 36 + filler, true);
  header.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"
  header.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt " chunk id (also covers mp4 'ftyp' offset check)
  return new File([header, new Uint8Array(filler).fill(0x55)], name, { type });
}

function sttReq(file: File | null, locale = "ar") {
  const fd = new FormData();
  if (file) fd.append("audio", file);
  if (locale) fd.append("locale", locale);
  return new NextRequest("http://localhost:3000/api/voice/stt", {
    method: "POST",
    body: fd,
  });
}

function rlOpts() {
  return rlMock.enforceRateLimit.mock.calls[0][1] as {
    bucket: string;
    identity?: string;
    perMinute: number;
    perHour: number;
    failOpen: boolean;
  };
}

describe("POST /api/voice/stt", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.verifySession.mockResolvedValue(null); // anonymous by default
    rlMock.enforceRateLimit.mockResolvedValue(null);
    vsMock.resolveSttProvider.mockReturnValue("gemini");
    vsMock.transcribeWithProvider.mockResolvedValue("  مرحباً، أريد استشارة قانونية  ");
  });

  it("serves ANONYMOUS visitors (no 401) — the concierge is on public pages", async () => {
    const res = await POST(sttReq(audioFile()));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "مرحباً، أريد استشارة قانونية" });
  });

  it("keys anonymous limits on the client IP at a halved budget", async () => {
    await POST(sttReq(audioFile()));
    const opts = rlOpts();
    expect(opts.bucket).toBe("voice-stt");
    expect(opts.identity).toBeUndefined(); // undefined → IP identity
    expect(opts.perMinute).toBe(5);
    expect(opts.perHour).toBe(30);
    expect(opts.failOpen).toBe(false);
  });

  it("keeps the full session-keyed budget for signed-in users", async () => {
    authMock.verifySession.mockResolvedValue({ id: "user-1", role: "CITIZEN" });
    await POST(sttReq(audioFile()));
    const opts = rlOpts();
    expect(opts.identity).toBe("user-1");
    expect(opts.perMinute).toBe(10);
    expect(opts.perHour).toBe(80);
    expect(opts.failOpen).toBe(false);
  });

  it("anonymous + no provider configured → 503 voice_not_configured, NOT 401", async () => {
    vsMock.resolveSttProvider.mockReturnValue(null);
    const res = await POST(sttReq(audioFile()));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "voice_not_configured" });
  });

  it("still rejects files whose magic bytes are not a known audio container", async () => {
    const fake = new File(
      [new TextEncoder().encode("<html><body>not audio at all</body></html>")],
      "evil.webm",
      { type: "audio/webm" },
    );
    const res = await POST(sttReq(fake));
    expect(res.status).toBe(415);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("unsupported_media_type");
    expect(vsMock.transcribeWithProvider).not.toHaveBeenCalled();
  });

  it("rejects requests without an audio part", async () => {
    const res = await POST(sttReq(null));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_request" });
  });

  it("passes the detected provider + locale to the transcription call", async () => {
    await POST(sttReq(audioFile("speech.mp4", "audio/mp4"), "en"));
    const call = vsMock.transcribeWithProvider.mock.calls[0][0] as Record<string, unknown>;
    expect(call.provider).toBe("gemini");
    expect(call.locale).toBe("en");
    expect(call.fileName).toBe("speech.mp4");
  });
});
