import "server-only";

/**
 * Lazy, failure-tolerant loader for the z-ai-web-dev-sdk.
 *
 * The SDK ships with the preview environment (it powers the natural neural
 * voice + the LLM escalation brain there) but is NOT a dependency of this
 * repository — production deploys (Vercel) don't carry it and don't need it:
 * they use the Gemini / OpenAI / ElevenLabs / Azure provider chain.
 *
 * Therefore the import is:
 * - dynamic (never evaluated unless a caller actually needs the client),
 * - annotated with webpackIgnore so bundling never tries to resolve it at
 *   build time (a missing optional module is a RUNTIME null, not a build
 *   error),
 * - wrapped in try/catch: any failure resolves to null and the callers fall
 *   back to their configured providers / browser engines.
 *
 * The result (success or failure) is memoized for the process lifetime.
 */

/** The subset of the SDK surface this app uses (audio TTS + chat LLM). */
export interface ZaiClient {
  audio: {
    tts: {
      create: (opts: {
        input: string;
        voice: string;
        speed: number;
        response_format: "wav" | "mp3" | "pcm";
        stream: boolean;
      }) => Promise<Response>;
    };
  };
  chat: {
    completions: {
      create: (opts: {
        messages: Array<{ role: string; content: string }>;
        thinking: { type: "disabled" | "enabled" };
      }) => Promise<{
        choices?: Array<{ message?: { content?: string } }>;
      }>;
    };
  };
}

let zaiClientPromise: Promise<ZaiClient | null> | null = null;

/** @internal test-only: forget the memoized client between test cases. */
export function __resetZaiClientForTests(): void {
  zaiClientPromise = null;
}

/**
 * Returns the initialized SDK client, or null when the package / credentials
 * are unavailable (e.g. any production deploy). Never throws.
 */
export function loadZaiClient(): Promise<ZaiClient | null> {
  if (!zaiClientPromise) {
    zaiClientPromise = (async () => {
      try {
        const mod = (await import(
          /* webpackIgnore: true */ "z-ai-web-dev-sdk"
        )) as {
          default?: { create: () => Promise<ZaiClient> };
        };
        const ZAI = mod?.default;
        if (!ZAI || typeof ZAI.create !== "function") return null;
        const client = await ZAI.create();
        if (!client?.audio?.tts?.create || !client?.chat?.completions?.create) {
          return null;
        }
        return client;
      } catch {
        // Package absent (production) or initialization failed — callers use
        // their configured providers instead. Deliberately not logged: this
        // is the expected state on every deploy outside the preview env.
        return null;
      }
    })();
  }
  return zaiClientPromise;
}
