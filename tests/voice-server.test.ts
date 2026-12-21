import { describe, expect, it, vi, afterEach } from "vitest";
import {
  VOICE_LIMITS,
  VoiceError,
  azureVoiceName,
  buildAzureSsml,
  escapeSsml,
  resolveSttProvider,
  resolveTtsProvider,
  sanitizeTranscript,
  synthesizeWithProvider,
  transcribeWithProvider,
  validateAudioUpload,
  validateTtsText,
} from "@/lib/voice-server";

const noEnv: Record<string, string | undefined> = {};

afterEach(() => {
  vi.restoreAllMocks();
  __resetGeminiSttModelMemoryForTests();
});

/* ── provider resolution ─────────────────────────────────────────────── */

describe("resolveSttProvider", () => {
  it("returns null when nothing is configured", () => {
    expect(resolveSttProvider(noEnv)).toBeNull();
  });

  it("auto-detects openai", () => {
    expect(resolveSttProvider({ OPENAI_API_KEY: "k" })).toBe("openai");
  });

  it("auto-detects groq", () => {
    expect(resolveSttProvider({ GROQ_API_KEY: "k" })).toBe("groq");
  });

  it("prefers openai when both keys exist", () => {
    expect(resolveSttProvider({ OPENAI_API_KEY: "k", GROQ_API_KEY: "g" })).toBe("openai");
  });

  it("honors an explicit provider override", () => {
    expect(
      resolveSttProvider({ VOICE_STT_PROVIDER: "groq", OPENAI_API_KEY: "k", GROQ_API_KEY: "g" }),
    ).toBe("groq");
  });

  it("refuses an explicit provider whose key is missing (never half-configured)", () => {
    expect(resolveSttProvider({ VOICE_STT_PROVIDER: "openai" })).toBeNull();
  });

  it("treats explicit 'none' and unknown values as off", () => {
    expect(resolveSttProvider({ VOICE_STT_PROVIDER: "none", OPENAI_API_KEY: "k" })).toBeNull();
    expect(resolveSttProvider({ VOICE_STT_PROVIDER: "wat", OPENAI_API_KEY: "k" })).toBeNull();
  });
});

describe("resolveTtsProvider", () => {
  it("returns null when nothing is configured", () => {
    expect(resolveTtsProvider(noEnv)).toBeNull();
  });

  it("auto-detects elevenlabs first", () => {
    expect(resolveTtsProvider({ ELEVENLABS_API_KEY: "e", OPENAI_API_KEY: "o" })).toBe("elevenlabs");
  });

  it("auto-detects openai next", () => {
    expect(resolveTtsProvider({ OPENAI_API_KEY: "o" })).toBe("openai");
  });

  it("auto-detects azure only with key AND region", () => {
    expect(resolveTtsProvider({ AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "uaenorth" })).toBe("azure");
    expect(resolveTtsProvider({ AZURE_SPEECH_KEY: "k" })).toBeNull();
    expect(resolveTtsProvider({ AZURE_SPEECH_REGION: "uaenorth" })).toBeNull();
  });

  it("honors an explicit override and 'none'", () => {
    expect(
      resolveTtsProvider({
        VOICE_TTS_PROVIDER: "azure",
        OPENAI_API_KEY: "o",
        AZURE_SPEECH_KEY: "k",
        AZURE_SPEECH_REGION: "uaenorth",
      }),
    ).toBe("azure");
    expect(resolveTtsProvider({ VOICE_TTS_PROVIDER: "none", OPENAI_API_KEY: "o" })).toBeNull();
    expect(resolveTtsProvider({ VOICE_TTS_PROVIDER: "elevenlabs" })).toBeNull();
  });
});

/* ── validation ──────────────────────────────────────────────────────── */

describe("validateAudioUpload", () => {
  it("accepts normal audio and empty mimetypes", () => {
    expect(() => validateAudioUpload({ size: 1024, type: "audio/webm;codecs=opus" })).not.toThrow();
    expect(() => validateAudioUpload({ size: 500, type: "" })).not.toThrow();
    expect(() => validateAudioUpload({ size: 500, type: "video/webm" })).not.toThrow();
  });

  // Audit fix (§5.3): magic-byte sniffing of the container signature.
  it("accepts known audio containers when leading bytes are supplied", () => {
    const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 1, 2, 3, 4, 5, 6, 7, 8]); // 'ftyp'
    const ogg = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const mp3 = new Uint8Array([0x49, 0x44, 0x33, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3, 4]);
    const wav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const bytes of [webm, mp4, ogg, mp3, wav]) {
      expect(() => validateAudioUpload({ size: 1024, type: "application/octet-stream" }, bytes)).not.toThrow();
    }
  });

  it("rejects non-audio payloads even when the client MIME lies (415)", () => {
    // e.g. a zip/html/exe pretending to be application/octet-stream
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const html = new Uint8Array([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); // '<html>'
    for (const bytes of [zip, html]) {
      try {
        validateAudioUpload({ size: 1024, type: "application/octet-stream" }, bytes);
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(VoiceError);
        expect((e as VoiceError).code).toBe("unsupported_media_type");
        expect((e as VoiceError).httpStatus).toBe(415);
      }
    }
  });

  it("skips signature enforcement when no bytes are supplied (back-compat)", () => {
    expect(() => validateAudioUpload({ size: 1024, type: "audio/webm" })).not.toThrow();
  });

  it("rejects empty recordings", () => {
    try {
      validateAudioUpload({ size: 0, type: "audio/webm" });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(VoiceError);
      expect((e as VoiceError).code).toBe("invalid_request");
      expect((e as VoiceError).httpStatus).toBe(400);
    }
  });

  it("rejects oversized recordings with 413", () => {
    try {
      validateAudioUpload({ size: VOICE_LIMITS.maxAudioBytes + 1, type: "audio/webm" });
      expect.unreachable();
    } catch (e) {
      expect((e as VoiceError).code).toBe("audio_too_large");
      expect((e as VoiceError).httpStatus).toBe(413);
    }
  });

  it("rejects non-audio mimetypes with 415", () => {
    try {
      validateAudioUpload({ size: 10, type: "text/plain" });
      expect.unreachable();
    } catch (e) {
      expect((e as VoiceError).code).toBe("unsupported_media_type");
      expect((e as VoiceError).httpStatus).toBe(415);
    }
  });
});

describe("validateTtsText", () => {
  it("trims and strips control characters", () => {
    expect(validateTtsText("  hello\u0000\u0007 world ")).toBe("hello world");
    expect(validateTtsText("line1\nline2")).toBe("line1\nline2");
  });

  it("rejects empty text", () => {
    expect(() => validateTtsText("   ")).toThrow(VoiceError);
    try {
      validateTtsText("  ");
      expect.unreachable();
    } catch (e) {
      expect((e as VoiceError).httpStatus).toBe(400);
    }
  });

  it("rejects text above the limit and allows exactly the limit", () => {
    const long = "ا".repeat(VOICE_LIMITS.maxTtsChars + 1);
    expect(() => validateTtsText(long)).toThrow(/text_too_long/);
    try {
      validateTtsText(long);
    } catch (e) {
      expect((e as VoiceError).httpStatus).toBe(413);
    }
    expect(() => validateTtsText("ا".repeat(VOICE_LIMITS.maxTtsChars))).not.toThrow();
  });
});

describe("sanitizeTranscript", () => {
  it("trims, strips control chars, and caps length", () => {
    expect(sanitizeTranscript("  سلام\u0002 عليكم ")).toBe("سلام عليكم");
    expect(sanitizeTranscript("ا".repeat(VOICE_LIMITS.maxTranscriptChars + 50)).length).toBe(
      VOICE_LIMITS.maxTranscriptChars,
    );
  });
});

/* ── Azure SSML ──────────────────────────────────────────────────────── */

describe("escapeSsml / buildAzureSsml", () => {
  it("escapes all XML-special characters", () => {
    expect(escapeSsml(`<&>"'`)).toBe("&lt;&amp;&gt;&quot;&apos;");
  });

  it("uses a UAE Arabic voice for ar", () => {
    const ssml = buildAzureSsml("مرحبا", "ar", {});
    expect(ssml).toContain('xml:lang="ar-AE"');
    expect(ssml).toContain('voice name="ar-AE-FatimaNeural"');
    expect(ssml).toContain("مرحبا");
  });

  it("uses an English voice for en and honors the override", () => {
    expect(buildAzureSsml("hi", "en", {})).toContain('voice name="en-US-JennyNeural"');
    expect(azureVoiceName("ar", { AZURE_TTS_VOICE: "ar-EG-SalmaNeural" })).toBe(
      "ar-EG-SalmaNeural",
    );
  });

  it("prevents SSML injection through the text", () => {
    const ssml = buildAzureSsml('</voice><break time="9999s"/>', "ar", {});
    expect(ssml).not.toContain("</voice><break");
    expect(ssml).toContain("&lt;/voice&gt;");
  });
});

/* ── upstream: transcription ─────────────────────────────────────────── */

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("transcribeWithProvider", () => {
  const audio = new Blob(["fake-audio-bytes"], { type: "audio/webm" });

  it("posts multipart to OpenAI with model + language and returns sanitized text", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      expect(init?.method).toBe("POST");
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
      const form = init?.body as FormData;
      expect(form.get("model")).toBe("whisper-1");
      // Auto-detect: a forced language turned speech into wrong-script text.
      expect(form.get("language")).toBeNull();
      expect(form.get("response_format")).toBe("json");
      return jsonResponse(200, { text: "  مرحباً \n بك " });
    });
    const text = await transcribeWithProvider({
      provider: "openai",
      audio,
      fileName: "speech.webm",
      locale: "ar",
      env: { OPENAI_API_KEY: "sk-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe("مرحباً \n بك");
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.openai.com/v1/audio/transcriptions");
  });

  it("uses the Groq endpoint and turbo model", async () => {
    const fetchImpl = vi.fn(async (_url: string) => jsonResponse(200, { text: "hello" }));
    await transcribeWithProvider({
      provider: "groq",
      audio,
      fileName: "speech.webm",
      locale: "en",
      env: { GROQ_API_KEY: "gsk-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(fetchImpl.mock.calls[0][0]).toBe(
      "https://api.groq.com/openai/v1/audio/transcriptions",
    );
  });

  it("fails closed without a key", async () => {
    await expect(
      transcribeWithProvider({
        provider: "openai",
        audio,
        fileName: "speech.webm",
        locale: "ar",
        env: {},
      }),
    ).rejects.toMatchObject({ code: "voice_not_configured", httpStatus: 503 });
  });

  it("maps 401 to provider_auth (502)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(401, { error: "nope" }));
    await expect(
      transcribeWithProvider({
        provider: "openai",
        audio,
        fileName: "speech.webm",
        locale: "ar",
        env: { OPENAI_API_KEY: "bad" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "provider_auth", httpStatus: 502 });
  });

  it("maps 429 to provider_rate_limited (429)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(429, {}));
    await expect(
      transcribeWithProvider({
        provider: "groq",
        audio,
        fileName: "speech.webm",
        locale: "ar",
        env: { GROQ_API_KEY: "k" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "provider_rate_limited", httpStatus: 429 });
  });

  it("maps empty transcripts to empty_result", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { text: "   " }));
    await expect(
      transcribeWithProvider({
        provider: "openai",
        audio,
        fileName: "speech.webm",
        locale: "ar",
        env: { OPENAI_API_KEY: "k" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "empty_result" });
  });

  it("maps a hung upstream to provider_timeout (504)", async () => {
    const fetchImpl = (_url: string | URL, init?: RequestInit): Promise<Response> =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    await expect(
      transcribeWithProvider({
        provider: "openai",
        audio,
        fileName: "speech.webm",
        locale: "ar",
        env: { OPENAI_API_KEY: "k" },
        timeoutMs: 10,
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "provider_timeout", httpStatus: 504 });
  });
});

/* ── upstream: synthesis ─────────────────────────────────────────────── */

describe("synthesizeWithProvider", () => {
  function audioResponse(): Response {
    return new Response(new Uint8Array([1, 2, 3, 4]).buffer, {
      status: 200,
      headers: { "Content-Type": "audio/mpeg" },
    });
  }

  it("calls OpenAI TTS with model/voice/input and returns mp3 bytes", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
      const body = JSON.parse(String(init?.body)) as Record<string, string>;
      expect(body.model).toBe("gpt-4o-mini-tts");
      expect(body.voice).toBe("shimmer");
      expect(body.input).toBe("مرحباً بكم");
      expect(body.response_format).toBe("mp3");
      return audioResponse();
    });
    const out = await synthesizeWithProvider({
      provider: "openai",
      text: "مرحباً بكم",
      locale: "ar",
      env: { OPENAI_API_KEY: "sk-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out.contentType).toBe("audio/mpeg");
    expect(out.audio.byteLength).toBe(4);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.openai.com/v1/audio/speech");
  });

  it("honors OPENAI_TTS_VOICE / OPENAI_TTS_MODEL overrides", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as Record<string, string>;
      expect(body.model).toBe("tts-1");
      expect(body.voice).toBe("alloy");
      return audioResponse();
    });
    await synthesizeWithProvider({
      provider: "openai",
      text: "hi",
      locale: "en",
      env: { OPENAI_API_KEY: "k", OPENAI_TTS_MODEL: "tts-1", OPENAI_TTS_VOICE: "alloy" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
  });

  it("calls ElevenLabs with the xi-api-key and multilingual model", async () => {
    const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toContain(
        "https://api.elevenlabs.io/v1/text-to-speech/VOICE123?output_format=mp3_44100_128",
      );
      expect((init?.headers as Record<string, string>)["xi-api-key"]).toBe("el-test");
      const body = JSON.parse(String(init?.body)) as Record<string, string>;
      expect(body.model_id).toBe("eleven_multilingual_v2");
      expect(body.text).toBe("مرحباً");
      return audioResponse();
    });
    await synthesizeWithProvider({
      provider: "elevenlabs",
      text: "مرحباً",
      locale: "ar",
      env: { ELEVENLABS_API_KEY: "el-test", ELEVENLABS_VOICE_ID: "VOICE123" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
  });

  it("posts SSML to the Azure regional endpoint with UAE voice", async () => {
    const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe("https://uaenorth.tts.speech.microsoft.com/cognitiveservices/v1");
      const headers = init?.headers as Record<string, string>;
      expect(headers["Ocp-Apim-Subscription-Key"]).toBe("az-test");
      expect(headers["X-Microsoft-OutputFormat"]).toBe("audio-24khz-48kbitrate-mono-mp3");
      expect(headers["Content-Type"]).toBe("application/ssml+xml");
      const ssml = String(init?.body);
      expect(ssml).toContain('voice name="ar-AE-FatimaNeural"');
      expect(ssml).toContain("أهلاً");
      return audioResponse();
    });
    const out = await synthesizeWithProvider({
      provider: "azure",
      text: "أهلاً",
      locale: "ar",
      env: { AZURE_SPEECH_KEY: "az-test", AZURE_SPEECH_REGION: "uaenorth" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out.audio.byteLength).toBe(4);
  });

  it("fails closed without keys", async () => {
    await expect(
      synthesizeWithProvider({ provider: "openai", text: "x", locale: "ar", env: {} }),
    ).rejects.toMatchObject({ code: "voice_not_configured" });
  });

  it("maps upstream 401 to provider_auth", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(401, {}));
    await expect(
      synthesizeWithProvider({
        provider: "openai",
        text: "x",
        locale: "ar",
        env: { OPENAI_API_KEY: "bad" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "provider_auth", httpStatus: 502 });
  });
});

/* ── Gemini (zero-config default provider) ───────────────────────────── */

import {
  __resetGeminiSttModelMemoryForTests,
  extractGeminiText,
  geminiAudioMime,
  pcmBase64ToWav,
  rankGeminiSttModels,
} from "@/lib/voice-server";

describe("gemini provider resolution", () => {
  it("auto-selects gemini for both directions when only GEMINI_API_KEY exists", () => {
    expect(resolveSttProvider({ GEMINI_API_KEY: "g" })).toBe("gemini");
    expect(resolveTtsProvider({ GEMINI_API_KEY: "g" })).toBe("gemini");
  });

  it("keeps premium providers ahead of gemini when several keys exist", () => {
    expect(resolveSttProvider({ GEMINI_API_KEY: "g", OPENAI_API_KEY: "o" })).toBe("openai");
    expect(resolveSttProvider({ GEMINI_API_KEY: "g", GROQ_API_KEY: "q" })).toBe("groq");
    expect(resolveTtsProvider({ GEMINI_API_KEY: "g", ELEVENLABS_API_KEY: "e" })).toBe("elevenlabs");
    expect(resolveTtsProvider({ GEMINI_API_KEY: "g", AZURE_SPEECH_KEY: "k", AZURE_SPEECH_REGION: "r" })).toBe("azure");
  });

  it("honors explicit gemini override and refuses it without a key", () => {
    expect(resolveSttProvider({ VOICE_STT_PROVIDER: "gemini", GEMINI_API_KEY: "g" })).toBe("gemini");
    expect(resolveSttProvider({ VOICE_STT_PROVIDER: "gemini" })).toBeNull();
    expect(resolveTtsProvider({ VOICE_TTS_PROVIDER: "gemini", GEMINI_API_KEY: "g" })).toBe("gemini");
    expect(resolveTtsProvider({ VOICE_TTS_PROVIDER: "gemini" })).toBeNull();
  });
});

describe("geminiAudioMime", () => {
  it("strips codec parameters and lowercases", () => {
    expect(geminiAudioMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(geminiAudioMime("AUDIO/MP4")).toBe("audio/mp4");
  });

  it("defaults empty types and normalizes stray video containers", () => {
    expect(geminiAudioMime("")).toBe("audio/webm");
    expect(geminiAudioMime("video/webm;codecs=vp8")).toBe("audio/webm");
  });
});

describe("extractGeminiText", () => {
  it("concatenates candidate text parts", () => {
    const json = {
      candidates: [{ content: { parts: [{ text: " مرحباً " }, { text: "بك" }] } }],
    };
    expect(extractGeminiText(json)).toBe("مرحباً بك");
  });

  it("returns empty string for blocked or malformed responses", () => {
    expect(extractGeminiText({})).toBe("");
    expect(extractGeminiText({ candidates: [] })).toBe("");
    expect(extractGeminiText({ candidates: [{ content: {} }] })).toBe("");
  });
});

describe("pcmBase64ToWav", () => {
  it("wraps PCM bytes in a valid 44-byte RIFF/WAV header", () => {
    // 4 PCM bytes → 48-byte WAV
    const b64 = Buffer.from([0x01, 0x02, 0x03, 0x04]).toString("base64");
    const wav = new Uint8Array(pcmBase64ToWav(b64, 24000));
    expect(wav.byteLength).toBe(48);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");
    expect(String.fromCharCode(...wav.slice(36, 40))).toBe("data");
    const view = new DataView(wav.buffer);
    expect(view.getUint32(4, true)).toBe(36 + 4); // riff size
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(24000); // sample rate
    expect(view.getUint32(40, true)).toBe(4); // data size
    expect([...wav.slice(44)]).toEqual([0x01, 0x02, 0x03, 0x04]);
  });
});

describe("transcribeWithProvider (gemini)", () => {
  const audio = new Blob(["fake-audio-bytes"], { type: "audio/webm;codecs=opus" });

  it("posts inline base64 audio to generateContent and returns sanitized text", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      expect(String(_url)).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      );
      expect((init?.headers as Record<string, string>)["x-goog-api-key"]).toBe("g-test");
      const body = JSON.parse(String(init?.body));
      const part = body.contents[0].parts[0];
      expect(part.inlineData.mimeType).toBe("audio/webm");
      expect(Buffer.from(part.inlineData.data, "base64").toString()).toBe("fake-audio-bytes");
      expect(body.contents[0].parts[1].text).toContain("Arabic");
      return jsonResponse(200, {
        candidates: [{ content: { parts: [{ text: " مرحباً بك " }] } }],
      });
    });
    const text = await transcribeWithProvider({
      provider: "gemini",
      audio,
      fileName: "speech.webm",
      locale: "ar",
      env: { GEMINI_API_KEY: "g-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe("مرحباً بك");
  });

  it("fails closed without a key and maps empty transcripts", async () => {
    await expect(
      transcribeWithProvider({
        provider: "gemini",
        audio,
        fileName: "s.webm",
        locale: "ar",
        env: {},
      }),
    ).rejects.toMatchObject({ code: "voice_not_configured" });

    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, { candidates: [{ content: { parts: [{ text: "  " }] } }] }),
    );
    await expect(
      transcribeWithProvider({
        provider: "gemini",
        audio,
        fileName: "s.webm",
        locale: "ar",
        env: { GEMINI_API_KEY: "g" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "empty_result" });
  });
});

describe("synthesizeWithProvider (gemini)", () => {
  it("wraps returned PCM in a WAV and reports audio/wav", async () => {
    const pcm = Buffer.from([0x10, 0x00, 0x20, 0x00]).toString("base64");
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.generationConfig.responseModalities).toEqual(["AUDIO"]);
      expect(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe("Aoede");
      return jsonResponse(200, {
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm } }] } },
        ],
      });
    });
    const out = await synthesizeWithProvider({
      provider: "gemini",
      text: "أهلاً وسهلاً",
      locale: "ar",
      env: { GEMINI_API_KEY: "g-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out.contentType).toBe("audio/wav");
    const wav = new Uint8Array(out.audio);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(wav.byteLength).toBe(44 + 4);
  });

  it("falls through a 404 model name to the next candidate", async () => {
    const pcm = Buffer.from([0x01, 0x01]).toString("base64");
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL) => {
      urls.push(String(url));
      if (urls.length === 1) return jsonResponse(404, { error: { message: "model not found" } });
      return jsonResponse(200, {
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm } }] } },
        ],
      });
    });
    const out = await synthesizeWithProvider({
      provider: "gemini",
      text: "hi",
      locale: "en",
      env: { GEMINI_API_KEY: "g-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(urls.length).toBe(2);
    expect(urls[0]).toContain("gemini-3.8-flash-tts");
    expect(urls[1]).toContain("gemini-2.5-flash-tts");
    expect(out.contentType).toBe("audio/wav");
  });

  it("fails closed without a key", async () => {
    await expect(
      synthesizeWithProvider({ provider: "gemini", text: "x", locale: "ar", env: {} }),
    ).rejects.toMatchObject({ code: "voice_not_configured" });
  });
});

describe("upstream diagnostics", () => {
  const audio = new Blob(["fake-audio-bytes"], { type: "audio/wav" });

  it("attaches the upstream status + provider reason to provider errors", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(400, { error: { code: 400, message: "Invalid JSON payload received.", status: "INVALID_ARGUMENT" } }),
    );
    try {
      await transcribeWithProvider({
        provider: "gemini",
        audio,
        fileName: "s.wav",
        locale: "ar",
        env: { GEMINI_API_KEY: "g" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(VoiceError);
      const ve = e as VoiceError;
      expect(ve.code).toBe("provider_error");
      expect(ve.upstreamStatus).toBe(400);
      expect(ve.upstreamReason).toContain("INVALID_ARGUMENT");
    }
  });

  it("maps network failures to provider_unreachable", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(
      transcribeWithProvider({
        provider: "gemini",
        audio,
        fileName: "s.wav",
        locale: "ar",
        env: { GEMINI_API_KEY: "g" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({ code: "provider_unreachable" });
  });

  it("classifies an invalid key as provider_auth regardless of 400 casing", async () => {
    // Google answers 403 for restricted keys; 400 for malformed ones — the
    // route surfaces both with the upstream status so the owner can tell them
    // apart from real provider outages.
    const fetchImpl = vi.fn(async () =>
      jsonResponse(403, { error: { code: 403, message: "Request had insufficient authentication scopes.", status: "PERMISSION_DENIED" } }),
    );
    try {
      await transcribeWithProvider({
        provider: "gemini",
        audio,
        fileName: "s.wav",
        locale: "ar",
        env: { GEMINI_API_KEY: "g" },
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
      expect.unreachable();
    } catch (e) {
      const ve = e as VoiceError;
      expect(ve.code).toBe("provider_auth");
      expect(ve.upstreamStatus).toBe(403);
    }
  });
});

describe("transcribeWithProvider (gemini model fall-through)", () => {
  const audio = new Blob(["fake-audio-bytes"], { type: "audio/wav" });

  it("falls through 503 high-demand to a model with capacity", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL) => {
      urls.push(String(url));
      // Cold path: discovery (ListModels) fires first and finds nothing new.
      if (String(url).includes("pageSize=200")) {
        return jsonResponse(200, { models: [] });
      }
      // 3.8-flash (×2 incl. retry) and 3.8-flash-lite (×2) are overloaded;
      // gemini-2.5-flash answers on its first try.
      if (urls.length <= 5) {
        return jsonResponse(503, {
          error: { code: 503, message: "The model is overloaded", status: "UNAVAILABLE" },
        });
      }
      return jsonResponse(200, {
        candidates: [{ content: { parts: [{ text: " تم " }] } }],
      });
    });
    const text = await transcribeWithProvider({
      provider: "gemini",
      audio,
      fileName: "s.wav",
      locale: "ar",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe("تم");
    expect(urls.length).toBe(6);
    expect(urls[0]).toContain("pageSize=200"); // discovery first on cold path
    expect(urls[1]).toContain("gemini-3.8-flash:");
    expect(urls[2]).toContain("gemini-3.8-flash:"); // same-model retry
    expect(urls[3]).toContain("gemini-3.8-flash-lite");
    expect(urls[5]).toContain("gemini-2.5-flash");
    // Real 503-retry backoff sleeps run inside transcribeWithProvider;
    // under full-suite parallel load this exceeds the 5s default timeout.
  }, 20_000);

  it("tries the next model candidate when Google retires one (404)", async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (url: string | URL) => {
      urls.push(String(url));
      if (String(url).includes("pageSize=200")) {
        return jsonResponse(200, { models: [] }); // discovery finds nothing new
      }
      if (urls.length === 2) {
        return jsonResponse(404, {
          error: {
            code: 404,
            message: "This model models/gemini-3.8-flash is no longer available.",
            status: "NOT_FOUND",
          },
        });
      }
      return jsonResponse(200, {
        candidates: [{ content: { parts: [{ text: " مرحباً " }] } }],
      });
    });
    const text = await transcribeWithProvider({
      provider: "gemini",
      audio,
      fileName: "s.wav",
      locale: "ar",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe("مرحباً");
    expect(urls.length).toBe(3);
    expect(urls[0]).toContain("pageSize=200"); // discovery first on cold path
    expect(urls[1]).toContain("gemini-3.8-flash");
    expect(urls[2]).toContain("gemini-3.8-flash-lite");
    // Same real-backoff flake guard as the 503 fall-through test above.
  }, 20_000);
});

describe("rankGeminiSttModels", () => {
  it("prefers latest aliases, then newest flash, then pro, and drops specialty models", () => {
    const ranked = rankGeminiSttModels([
      "gemini-2.5-flash",
      "gemini-3.8-pro",
      "gemini-3.8-flash",
      "gemini-3.8-flash-lite",
      "gemini-flash-latest",
      "gemini-embedding-001",
      "gemini-2.5-flash-tts",
      "gemma-3-27b",
      "gemini-3.8-flash-preview-tts",
    ]);
    expect(ranked[0]).toBe("gemini-flash-latest");
    expect(ranked).toContain("gemini-3.8-flash");
    expect(ranked.indexOf("gemini-3.8-flash")).toBeLessThan(ranked.indexOf("gemini-3.8-pro"));
    expect(ranked).not.toContain("gemini-2.5-flash-tts");
    expect(ranked).not.toContain("gemma-3-27b");
    expect(ranked).not.toContain("gemini-embedding-001");
  });
});

/* ── TTS plan + bundled z-ai preview provider ─────────────────────────── */

import {
  mergeWavBuffers,
  resolveTtsPlan,
  synthesizeWithZai,
  ZAI_TTS_DEFAULT_VOICE,
} from "@/lib/voice-server";
import type { ZaiClient } from "@/lib/zai-client";

describe("resolveTtsPlan", () => {
  it("reports both locales when an env provider is configured", async () => {
    const plan = await resolveTtsPlan({ GEMINI_API_KEY: "g" });
    expect(plan).toEqual({ envProvider: "gemini", zai: false, ttsLocales: ["ar", "en"] });
  });

  it("prefers premium env providers over the bundled preview voice", async () => {
    const plan = await resolveTtsPlan({ GEMINI_API_KEY: "g", ELEVENLABS_API_KEY: "e" });
    expect(plan.envProvider).toBe("elevenlabs");
    expect(plan.ttsLocales).toEqual(["ar", "en"]);
  });
});

describe("synthesizeWithZai", () => {
  const wav = () => {
    // 4 PCM bytes → 48-byte WAV (44-byte header + 4 data bytes)
    return pcmBase64ToWav(Buffer.from([0x01, 0x02, 0x03, 0x04]).toString("base64"), 24000, 1);
  };

  function fakeClient(opts: { fail?: number } = {}): ZaiClient {
    return {
      audio: {
        tts: {
          create: async (body: { input: string; voice: string; speed: number; response_format: string; stream: boolean }) => {
            expect(body.response_format).toBe("wav");
            expect(body.stream).toBe(false);
            expect(body.voice).toBe(ZAI_TTS_DEFAULT_VOICE); // female neural voice
            if (opts.fail) return new Response("nope", { status: opts.fail });
            return new Response(wav(), { status: 200, headers: { "Content-Type": "audio/wav" } });
          },
        },
      },
      chat: { completions: { create: async () => ({ choices: [] }) } },
    } as ZaiClient;
  }

  it("synthesizes via the bundled female neural voice and returns wav bytes", async () => {
    const out = await synthesizeWithZai({ text: "Welcome", client: fakeClient() });
    expect(out.contentType).toBe("audio/wav");
    expect(out.audio.byteLength).toBe(48);
    expect(String.fromCharCode(...new Uint8Array(out.audio).slice(0, 4))).toBe("RIFF");
  });

  it("chunks long text (z-ai caps input at 1024 chars) and merges the WAVs", async () => {
    const seen: string[] = [];
    const client: ZaiClient = {
      audio: { tts: { create: async (b: { input: string }) => {
        seen.push(b.input);
        expect(b.input.length).toBeLessThanOrEqual(1024);
        return new Response(wav(), { status: 200 });
      } } },
      chat: { completions: { create: async () => ({ choices: [] }) } },
    } as ZaiClient;
    const long = "Hello there. ".repeat(120); // ~1680 chars → 2+ chunks
    const out = await synthesizeWithZai({ text: long, client });
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(out.audio.byteLength).toBe(44 + 4 * seen.length);
  });

  it("fails closed without a client", async () => {
    await expect(synthesizeWithZai({ text: "hi", client: null })).rejects.toMatchObject({
      code: "voice_not_configured",
    });
  });

  it("maps upstream failures to provider_error", async () => {
    await expect(synthesizeWithZai({ text: "hi", client: fakeClient({ fail: 500 }) })).rejects.toMatchObject({
      code: "provider_error",
    });
  });
});

describe("mergeWavBuffers", () => {
  it("returns a single buffer untouched", () => {
    const one = pcmBase64ToWav("AAAA", 24000, 1);
    expect(mergeWavBuffers([one])).toBe(one);
  });

  it("concatenates the PCM payloads under one header", () => {
    const a = pcmBase64ToWav(Buffer.from([1, 2, 3, 4]).toString("base64"), 24000, 1);
    const b = pcmBase64ToWav(Buffer.from([5, 6, 7, 8]).toString("base64"), 24000, 1);
    const merged = new Uint8Array(mergeWavBuffers([a, b]));
    expect(merged.byteLength).toBe(44 + 8);
    expect(String.fromCharCode(...merged.slice(0, 4))).toBe("RIFF");
    expect(Array.from(merged.slice(44))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("falls back to the first buffer when formats disagree", () => {
    const a = pcmBase64ToWav("AAAA", 24000, 1);
    const b = pcmBase64ToWav("AAAA", 16000, 1); // different sample rate
    expect(mergeWavBuffers([a, b])).toBe(a);
  });
});

describe("gemini tts natural-pace style prompt", () => {
  const pcm = Buffer.from([0x01, 0x01]).toString("base64");
  const okResponse = () =>
    jsonResponse(200, {
      candidates: [
        { content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm } }] } },
      ],
    });

  it("prepends the style instruction so the voice speaks at a natural pace", async () => {
    let sent: string | null = null;
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { contents: Array<{ parts: Array<{ text: string }> }> };
      sent = body.contents[0].parts[0].text;
      return okResponse();
    });
    await synthesizeWithProvider({
      provider: "gemini",
      text: "مرحباً بك",
      locale: "ar",
      env: { GEMINI_API_KEY: "g" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(sent).toMatch(/^Say warmly and clearly/);
    expect(sent).toContain("مرحباً بك");
  });

  it("honors GEMINI_TTS_STYLE override (including disabling it)", async () => {
    let sent: string | null = null;
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as { contents: Array<{ parts: Array<{ text: string }> }> };
      sent = body.contents[0].parts[0].text;
      return okResponse();
    });
    await synthesizeWithProvider({
      provider: "gemini",
      text: "hi",
      locale: "en",
      env: { GEMINI_API_KEY: "g", GEMINI_TTS_STYLE: "" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(sent).toBe("hi");
  });
});
