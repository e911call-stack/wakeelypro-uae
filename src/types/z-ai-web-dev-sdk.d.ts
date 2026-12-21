/**
 * Ambient declaration for the OPTIONAL z-ai-web-dev-sdk dependency.
 *
 * The package ships with the preview environment but is intentionally NOT a
 * dependency of this repository (production uses the Gemini / OpenAI /
 * ElevenLabs / Azure provider chain). It is loaded dynamically — see
 * src/lib/zai-client.ts — so this stub only keeps `tsc --noEmit` happy and
 * documents the shape we rely on. If the SDK is ever installed for real, its
 * own types (if any) would be more specific than these.
 */
declare module "z-ai-web-dev-sdk" {
  /** Minimal structural shape used by src/lib/zai-client.ts. */
  export interface ZaiSdkInstance {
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
  export const ZAI: { create: () => Promise<ZaiSdkInstance> };
  export default ZAI;
}
