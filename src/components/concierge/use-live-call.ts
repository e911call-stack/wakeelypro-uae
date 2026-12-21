"use client";

/**
 * useLiveCall — hands-free, real-time voice call with the concierge.
 *
 * Architecture (ported from the nazarati2g voice assistant, which streams to
 * Gemini Live directly from the browser):
 *   1. POST /api/voice/live-token → one-use ephemeral token (persona, voice
 *      and tools are locked into it server-side).
 *   2. Open a Gemini Live websocket with that token.
 *   3. Stream the mic (16 kHz PCM) continuously; Google does the voice
 *      activity detection, so there is NO tapping per sentence.
 *   4. Play reply audio (24 kHz PCM) gaplessly as it streams in. When the
 *      caller talks over the bot Google sends `interrupted` and playback is
 *      cut instantly (barge-in).
 *   5. Tool calls from the model are handed to the page (`onToolCall`), which
 *      runs them through the SAME validated tool pipeline as the text chat.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleGenAI, type FunctionCall, type LiveServerMessage, type Session } from "@google/genai";
import { MicCapture, PcmPlayer, floatTo16BitPcmBase64 } from "@/lib/voice-live/audio";
import type { ConciergeLocale } from "@/lib/concierge/types";

export type LiveCallStatus = "idle" | "connecting" | "live";
export type LiveCallErrorCode = "unsupported" | "mic" | "rate" | "not_configured" | "generic" | "ended";

class LiveCallError extends Error {
  constructor(
    public code: LiveCallErrorCode,
    public detail?: string,
  ) {
    super(code);
  }
}

/** True only for real microphone problems (blocked / missing / busy). */
function isMicProblem(err: unknown): boolean {
  const name = err instanceof Error ? err.name : "";
  return (
    name === "NotAllowedError" ||
    name === "SecurityError" ||
    name === "NotFoundError" ||
    name === "NotReadableError" ||
    name === "OverconstrainedError" ||
    name === "AbortError"
  );
}

function describeError(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`.slice(0, 120);
  return String(err).slice(0, 120);
}

export interface UseLiveCallOptions {
  /** Active conversation language (picks the opening language of the call). */
  locale: ConciergeLocale;
  /** A chunk of live transcript (caller speech or bot speech). */
  onText: (role: "user" | "assistant", chunk: string) => void;
  /** The current exchange finished — next chunk starts a new message. */
  onTurnComplete: () => void;
  /** Run a platform tool; the returned object is sent back to the model. */
  onToolCall: (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  onError: (code: LiveCallErrorCode, detail?: string) => void;
}

function detectSupport(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { AudioContext?: unknown; AudioWorkletNode?: unknown };
  return (
    typeof navigator.mediaDevices?.getUserMedia === "function" && Boolean(w.AudioContext) && Boolean(w.AudioWorkletNode)
  );
}

export function useLiveCall(opts: UseLiveCallOptions) {
  const [status, setStatus] = useState<LiveCallStatus>("idle");
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);

  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  const statusRef = useRef<LiveCallStatus>("idle");
  const sessionRef = useRef<Session | null>(null);
  const micRef = useRef<MicCapture | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const limitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speakPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSupported(detectSupport());
  }, []);

  const setStatusBoth = useCallback((s: LiveCallStatus) => {
    statusRef.current = s;
    setStatus(s);
  }, []);

  const stop = useCallback(async () => {
    if (limitTimerRef.current) clearTimeout(limitTimerRef.current);
    limitTimerRef.current = null;
    if (speakPollRef.current) clearInterval(speakPollRef.current);
    speakPollRef.current = null;
    const session = sessionRef.current;
    const mic = micRef.current;
    const player = playerRef.current;
    sessionRef.current = null; // marks the close as intentional
    micRef.current = null;
    playerRef.current = null;
    try {
      session?.close();
    } catch {
      /* already closed */
    }
    await mic?.stop();
    await player?.close();
    setSpeaking(false);
    setStatusBoth("idle");
  }, [setStatusBoth]);

  const runTools = useCallback(async (calls: FunctionCall[]) => {
    const functionResponses = await Promise.all(
      calls.map(async (call) => {
        try {
          const output = await optsRef.current.onToolCall(call.name ?? "", (call.args ?? {}) as Record<string, unknown>);
          return { id: call.id, name: call.name, response: { output } };
        } catch {
          return {
            id: call.id,
            name: call.name,
            response: { error: "The action failed. Tell the caller briefly and offer to try again or use the on-screen links." },
          };
        }
      }),
    );
    sessionRef.current?.sendToolResponse({ functionResponses });
  }, []);

  const onMessage = useCallback(
    (msg: LiveServerMessage) => {
      const content = msg.serverContent;
      if (content?.interrupted) playerRef.current?.stop();

      for (const part of content?.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) playerRef.current?.enqueue(part.inlineData.data);
      }
      if (content?.inputTranscription?.text) optsRef.current.onText("user", content.inputTranscription.text);
      if (content?.outputTranscription?.text) optsRef.current.onText("assistant", content.outputTranscription.text);
      if (content?.turnComplete) optsRef.current.onTurnComplete();

      const calls = msg.toolCall?.functionCalls;
      if (calls?.length) void runTools(calls);
    },
    [runTools],
  );

  const start = useCallback(async () => {
    if (statusRef.current !== "idle") return;
    setStatusBoth("connecting");
    try {
      if (!detectSupport()) throw new LiveCallError("unsupported");

      const res = await fetch("/api/voice/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: optsRef.current.locale }),
      });
      if (res.status === 429) throw new LiveCallError("rate");
      if (res.status === 503) throw new LiveCallError("not_configured");
      if (!res.ok) throw new LiveCallError("generic");
      const { token, model, maxSeconds } = (await res.json()) as {
        token: string;
        model: string;
        maxSeconds: number;
      };

      // Created inside the click handler so iOS/Safari allow audio playback.
      playerRef.current = new PcmPlayer();

      // Ephemeral tokens only work on the v1alpha API.
      const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1alpha" } });
      sessionRef.current = await ai.live.connect({
        model,
        callbacks: {
          onmessage: onMessage,
          onerror: (ev) => {
            console.error("[live-call] socket error:", ev);
            optsRef.current.onError("generic", "connection error");
          },
          onclose: () => {
            if (sessionRef.current) {
              // Closed by the server (time limit / network) — not by us.
              optsRef.current.onError("ended");
              void stop();
            }
          },
        },
      });

      micRef.current = new MicCapture();
      try {
        await micRef.current.start((chunk) => {
          sessionRef.current?.sendRealtimeInput({
            audio: { data: floatTo16BitPcmBase64(chunk), mimeType: "audio/pcm;rate=16000" },
          });
        });
      } catch (err) {
        console.error("[live-call] microphone setup failed:", err);
        throw new LiveCallError(isMicProblem(err) ? "mic" : "generic", describeError(err));
      }

      setStatusBoth("live");
      speakPollRef.current = setInterval(() => {
        const playing = playerRef.current?.isPlaying() ?? false;
        setSpeaking((prev) => (prev === playing ? prev : playing));
      }, 150);
      limitTimerRef.current = setTimeout(() => {
        optsRef.current.onError("ended");
        void stop();
      }, Math.max(30, maxSeconds - 5) * 1000);
    } catch (e) {
      console.error("[live-call] start failed:", e);
      await stop();
      if (e instanceof LiveCallError) optsRef.current.onError(e.code, e.detail);
      else optsRef.current.onError("generic", describeError(e));
    }
  }, [onMessage, setStatusBoth, stop]);

  // Always release the mic and socket when the component unmounts.
  useEffect(() => {
    return () => {
      void stop();
    };
  }, [stop]);

  return { status, speaking, supported, start, stop };
}
