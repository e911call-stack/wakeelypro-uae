import { describe, expect, it, vi } from "vitest";
import { transcribeWithProvider } from "@/lib/voice-server";

/**
 * Regression guard: the speech-to-text request must NOT force a language from
 * the page language. On the English site, Arabic speech was sent with
 * language=en and came back as random-script text.
 */
describe("speech-to-text language (regression)", () => {
  const audio = new Blob(["fake-audio-bytes"], { type: "audio/webm" });

  function whisperFetch() {
    return vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const form = init?.body as FormData;
      expect(form.get("language")).toBeNull();
      return new Response(JSON.stringify({ text: "مرحبا" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
  }

  it("does not force Arabic when the page is in English", async () => {
    const fetchImpl = whisperFetch();
    await transcribeWithProvider({
      provider: "openai",
      audio,
      fileName: "speech.webm",
      locale: "en",
      env: { OPENAI_API_KEY: "sk-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("sends an Arabic vocabulary hint instead of a language", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const form = init?.body as FormData;
      expect(String(form.get("prompt"))).toMatch(/[\u0600-\u06FF]/);
      return new Response(JSON.stringify({ text: "x" }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    await transcribeWithProvider({
      provider: "groq",
      audio,
      fileName: "speech.webm",
      locale: "en",
      env: { GROQ_API_KEY: "gsk-test" },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
