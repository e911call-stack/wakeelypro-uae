"use client";

/**
 * useConciergeVoice — the concierge's speech pipeline.
 *
 * Ported 1:1 from the battle-tested site-assistant voice stack (v2 + v3):
 *
 * - TTS: cloud-first when /api/voice/status reports a provider (neural mp3 via
 *   <audio>, CSP media-src blob: is allowed for exactly this), else the best
 *   browser voice — ranked neural > Google > premium > legacy, chunked into
 *   short utterances so speech starts fast and never gets cut off (Chrome
 *   long-utterance bug).
 * - STT: cloud-first (MediaRecorder → /api/voice/stt), else the browser
 *   SpeechRecognition engine with the Arabic locale chain ar-AE → ar-SA → ar.
 *   Transient cloud failures transparently retry on the browser engine.
 * - Mic failures are EXPLAINED in the user's language (blocked mic, no mic,
 *   network, silence) instead of dying quietly; a 12s safety net stops
 *   listening in a silent room.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SR_LANG_CHAINS,
  chunkSpeechText,
  pickVoice,
  rankVoices,
  type AssistantLocale,
} from "@/lib/assistant";

/* ---------------- narrow speech types (lib.dom coverage varies) ------- */

type SrResultLike = ArrayLike<{ transcript?: string }> & { isFinal?: boolean };
type SrEventLike = { results: ArrayLike<SrResultLike> };
type SrErrorLike = { error?: string };
type SrInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SrEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: SrErrorLike) => void) | null;
};
type SrCtor = new () => SrInstance;

function getSrCtor(): SrCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SrCtor; webkitSpeechRecognition?: SrCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/* ---------------- error copy (bilingual) ------------------------------ */

function micErrorMessage(code: string, L: AssistantLocale): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return L === "ar"
        ? "الميكروفون محجوب لهذا الموقع. اضغط على أيقونة القفل بجانب عنوان الموقع في شريط المتصفح، فعّل الميكروفون (سماح)، ثم أعد المحاولة."
        : "The microphone is blocked for this site. Click the lock icon next to the address bar, allow the microphone, then try again.";
    case "audio-capture":
      return L === "ar"
        ? "لم أستطع الوصول إلى الميكروفون. تأكد من وجود ميكروفون متصل وأن تطبيقاً آخر لا يستخدمه."
        : "I couldn't access a microphone. Make sure one is connected and not in use by another app.";
    case "network":
      return L === "ar"
        ? "التعرف على الصوت يحتاج اتصالاً مستقراً بالإنترنت. تحقق من اتصالك ثم أعد المحاولة."
        : "Speech recognition needs a stable internet connection. Check yours and try again.";
    case "no-speech":
      return L === "ar"
        ? "لم أسمع أي كلام. اقترب من الميكروفون وتحدث بوضوح ثم حاول مرة أخرى."
        : "I didn't hear anything. Move closer to the microphone, speak clearly, and try again.";
    default:
      return L === "ar"
        ? "تعذّر استخدام الميكروفون الآن — يمكنك الكتابة بدلاً من التحدث."
        : "The microphone isn't working right now — you can type instead.";
  }
}

function serverSttErrorMessage(code: string, L: AssistantLocale): string {
  switch (code) {
    case "rate_limited":
      return L === "ar"
        ? "عدد كبير من المحاولات المتتالية. انتظر قليلاً ثم حاول مرة أخرى."
        : "Too many attempts in a row. Wait a moment and try again.";
    case "voice_not_configured":
      return L === "ar"
        ? "التعرف الصوتي السحابي غير مفعّل بعد على الموقع. يمكنك الكتابة بدلاً من التحدث."
        : "Cloud speech recognition isn't enabled yet — you can type instead.";
    case "audio_too_large":
      return L === "ar"
        ? "التسجيل أطول من المسموح. تحدّث باختصار ثم أعد المحاولة."
        : "The recording is too long. Keep it short and try again.";
    case "provider_timeout":
    case "provider_error":
    case "provider_unreachable":
      return L === "ar"
        ? "تعذر الاتصال بخدمة التعرف على الصوت. تحقق من اتصالك ثم أعد المحاولة."
        : "Couldn't reach the speech service. Check your connection and try again.";
    case "empty_result":
      return micErrorMessage("no-speech", L);
    default:
      return micErrorMessage("default", L);
  }
}

class ServerSttError extends Error {
  constructor(public code: string) {
    super(code);
    this.name = "ServerSttError";
  }
}

/** Best MediaRecorder mimetype for the current browser ("" = default). */
function pickRecorderMime(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus", // Chrome/Edge/Android — best compression
    "audio/webm",
    "audio/mp4", // Safari 14.1+
    "audio/ogg;codecs=opus", // Firefox
  ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      /* ignore */
    }
  }
  return "";
}

/* ---------------- the hook -------------------------------------------- */

type ServerVoiceStatus = {
  stt: boolean;
  tts: boolean;
  /** Which locales the server can synthesize (new; absent on older deploys). */
  ttsLocales?: ("ar" | "en")[];
};

const VOICE_ON_KEY = "assistant.voiceOn";
const VOICE_URI_KEY = "assistant.voiceURI";

export interface UseConciergeVoiceOptions {
  /** Active conversation language — drives recognition + synthesis locale. */
  locale: AssistantLocale;
  /** Called with a finalized transcript (typed or spoken). */
  onTranscript: (text: string) => void;
  /** Called with a user-facing notice (mic errors, retry notices). */
  onNotice: (text: string) => void;
}

export function useConciergeVoice({ locale, onTranscript, onNotice }: UseConciergeVoiceOptions) {
  const [voiceOn, setVoiceOn] = useState(false);
  const [srSupported, setSrSupported] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string | null>(null);
  const [srvVoice, setSrvVoice] = useState<ServerVoiceStatus | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [transcribing, setTranscribing] = useState(false);

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speakTimerRef = useRef<number | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const srvVoiceRef = useRef<ServerVoiceStatus | null>(null);
  const transcribingRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speakGenRef = useRef(0);
  const recRef = useRef<SrInstance | null>(null);
  const busyRef = useRef(false); // a turn is being processed

  const transcriptRef = useRef(onTranscript);
  useEffect(() => {
    transcriptRef.current = onTranscript;
  }, [onTranscript]);
  const noticeRef = useRef(onNotice);
  useEffect(() => {
    noticeRef.current = onNotice;
  }, [onNotice]);

  const localeVoices = rankVoices(availableVoices, locale);
  const sttAvailable = (srvVoice?.stt ?? false) || srSupported;

  /* ---------------- persistence + server status ---------------- */

  useEffect(() => {
    try {
      if (localStorage.getItem(VOICE_ON_KEY) === "1") setVoiceOn(true);
      const uri = localStorage.getItem(VOICE_URI_KEY);
      if (uri) setSelectedVoiceURI(uri);
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/voice/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Partial<ServerVoiceStatus> | null) => {
        if (!alive || !d) return;
        const ttsLocales = Array.isArray(d.ttsLocales)
          ? d.ttsLocales.filter((l) => l === "ar" || l === "en")
          : d.tts
            ? (["ar", "en"] as ("ar" | "en")[])
            : [];
        const next: ServerVoiceStatus = {
          stt: Boolean(d.stt),
          tts: Boolean(d.tts),
          ttsLocales,
        };
        srvVoiceRef.current = next;
        setSrvVoice(next);
      })
      .catch(() => {
        /* status unavailable → browser engines */
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setSrSupported(Boolean(getSrCtor()));
  }, []);

  /* ---------------- TTS voices ---------------- */

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    const load = () => {
      const vs = synth.getVoices();
      if (vs.length) {
        voicesRef.current = vs;
        setAvailableVoices(vs);
      }
    };
    load();
    synth.addEventListener("voiceschanged", load);
    const t1 = window.setTimeout(load, 800);
    const t2 = window.setTimeout(load, 2500);
    return () => {
      synth.removeEventListener("voiceschanged", load);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    speakGenRef.current += 1;
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    const el = audioRef.current;
    if (el) {
      try {
        el.pause();
      } catch {
        /* ignore */
      }
      el.removeAttribute("src");
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const speakBrowser = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      const synth = window.speechSynthesis;
      try {
        synth.cancel();
      } catch {
        /* ignore */
      }
      if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
      // Chrome swallows speak() issued immediately after cancel() — start on
      // a short delay, and refresh the voice list first if it was empty.
      speakTimerRef.current = window.setTimeout(() => {
        let list = voicesRef.current;
        if (!list.length) {
          try {
            list = synth.getVoices();
            if (list.length) voicesRef.current = list;
          } catch {
            /* ignore */
          }
        }
        const best = pickVoice(list, locale, selectedVoiceURI ?? undefined);
        const chunks = chunkSpeechText(text);
        for (const chunk of chunks) {
          try {
            const u = new SpeechSynthesisUtterance(chunk);
            if (best) u.voice = best;
            u.lang = best?.lang ?? (locale === "ar" ? "ar" : "en-US");
            // Arabic browser voices (Chrome's "Google العربية" in particular)
            // speak with a slow, drawn-out cadence — a small rate lift makes
            // the fallback sound conversational instead of sluggish.
            u.rate = locale === "ar" ? 1.12 : 1.06;
            synth.speak(u);
          } catch {
            /* TTS is best-effort */
          }
        }
      }, 90);
    },
    [locale, selectedVoiceURI],
  );

  const playAudioBlob = useCallback((blob: Blob) => {
    return new Promise<void>((resolve, reject) => {
      try {
        const url = URL.createObjectURL(blob);
        const el = audioRef.current ?? new Audio();
        audioRef.current = el;
        el.onended = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        el.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("audio-playback-failed"));
        };
        el.src = url;
        void el.play().catch(() => {
          URL.revokeObjectURL(url);
          reject(new Error("audio-rejected"));
        });
      } catch (e) {
        reject(e instanceof Error ? e : new Error("audio-setup-failed"));
      }
    });
  }, []);

  const speakServer = useCallback(
    async (text: string) => {
      const gen = ++speakGenRef.current;
      const chunks = text.length > 600 ? chunkSpeechText(text, 450) : [text];
      for (const chunk of chunks) {
        if (gen !== speakGenRef.current) return; // superseded by stop/new speech
        try {
          const res = await fetch("/api/voice/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: chunk, locale }),
          });
          if (!res.ok) throw new Error(`tts-${res.status}`);
          const blob = await res.blob();
          if (gen !== speakGenRef.current) return;
          await playAudioBlob(blob);
        } catch {
          if (gen !== speakGenRef.current) return;
          speakBrowser(text);
          return;
        }
      }
    },
    [locale, playAudioBlob, speakBrowser],
  );

  const speak = useCallback(
    (text: string, opts?: { force?: boolean }) => {
      if (!voiceOn && !opts?.force) return;
      stopSpeaking();
      // The server voice is used ONLY when it covers the active language.
      // ttsLocales is the source of truth (an env provider covers both
      // locales; the bundled preview voice covers English only).
      const covers = srvVoiceRef.current?.ttsLocales ?? [];
      if (covers.includes(locale)) {
        void speakServer(text);
        return;
      }
      speakBrowser(text);
    },
    [voiceOn, locale, stopSpeaking, speakServer, speakBrowser],
  );

  const toggleVoice = useCallback(() => {
    setVoiceOn((v) => {
      const next = !v;
      try {
        localStorage.setItem(VOICE_ON_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      if (!next) stopSpeaking();
      return next;
    });
  }, [stopSpeaking]);

  /** Gates listening while a turn is being processed (prevents overlaps). */
  const setBusy = useCallback((v: boolean) => {
    busyRef.current = v;
  }, []);

  const changeVoice = useCallback((uri: string) => {
    setSelectedVoiceURI(uri);
    try {
      localStorage.setItem(VOICE_URI_KEY, uri);
    } catch {
      /* ignore */
    }
  }, []);

  /* ---------------- speech recognition ---------------- */

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* ignore */
    }
    try {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
    } catch {
      /* ignore */
    }
    recorderRef.current = null;
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      /* ignore */
    }
    streamRef.current = null;
    setListening(false);
    setInterim("");
  }, []);

  const startBrowserListening = useCallback(() => {
    const SR = getSrCtor();
    if (!SR || busyRef.current) return;
    stopSpeaking(); // avoid the mic hearing the bot's own voice
    try {
      recRef.current?.abort();
    } catch {
      /* ignore */
    }

    const clearStopTimer = () => {
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
    };

    const launch = () => {
      const chain = SR_LANG_CHAINS[locale];
      let idx = 0;
      let gotResult = false;

      const startWith = (i: number) => {
        let rec: SrInstance;
        try {
          rec = new SR();
        } catch {
          setListening(false);
          return;
        }
        recRef.current = rec;
        rec.lang = chain[i];
        rec.continuous = false;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        rec.onresult = (e) => {
          let finalText = "";
          let interimText = "";
          for (let r = 0; r < e.results.length; r++) {
            const res = e.results[r];
            for (let a = 0; a < res.length; a++) {
              const alt = res[a];
              if (res.isFinal) finalText += alt?.transcript ?? "";
              else interimText += alt?.transcript ?? "";
            }
          }
          if (interimText) setInterim(interimText);
          if (finalText.trim() && !gotResult) {
            gotResult = true;
            clearStopTimer();
            setInterim("");
            transcriptRef.current(finalText.trim().slice(0, 300));
          }
        };

        rec.onerror = (e) => {
          const code = e?.error ?? "";
          if (code === "aborted") return;
          // Some browsers/regions reject specific Arabic locales — fall
          // through the chain before giving up.
          if (code === "language-not-supported" && idx + 1 < chain.length) {
            try {
              rec.abort();
            } catch {
              /* ignore */
            }
            idx += 1;
            startWith(idx);
            return;
          }
          clearStopTimer();
          setListening(false);
          setInterim("");
          noticeRef.current(micErrorMessage(code, locale));
        };

        rec.onend = () => {
          clearStopTimer();
          setListening(false);
          setInterim("");
        };

        try {
          rec.start();
        } catch {
          // start() throws if a previous session is still shutting down.
          setListening(false);
          return;
        }
        setListening(true);
        // Safety net: never listen forever (e.g. silent room).
        stopTimerRef.current = window.setTimeout(() => {
          try {
            rec.stop();
          } catch {
            /* ignore */
          }
        }, 12000);
      };

      startWith(idx);
      setInterim("");
    };

    // If the mic was already denied we can skip the dead-end entirely and
    // explain how to fix it.
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      const permName = "microphone" as unknown as PermissionName;
      navigator.permissions
        .query({ name: permName })
        .then((st) => {
          if (st.state === "denied") {
            setListening(false);
            noticeRef.current(micErrorMessage("not-allowed", locale));
          } else {
            launch();
          }
        })
        .catch(() => launch());
    } else {
      launch();
    }
  }, [locale, stopSpeaking]);

  const startBrowserListeningRef = useRef(startBrowserListening);
  useEffect(() => {
    startBrowserListeningRef.current = startBrowserListening;
  }, [startBrowserListening]);

  const startServerListening = useCallback(() => {
    if (busyRef.current || transcribingRef.current) return;
    stopSpeaking(); // avoid the mic hearing the bot's own voice

    const clearStopTimer = () => {
      if (stopTimerRef.current !== null) {
        window.clearTimeout(stopTimerRef.current);
        stopTimerRef.current = null;
      }
    };

    const cleanupStream = () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      streamRef.current = null;
      recorderRef.current = null;
    };

    /** Codes that are usually transient → worth one automatic browser-engine retry. */
    const TRANSIENT_STT_CODES = new Set([
      "provider_error",
      "provider_timeout",
      "provider_unreachable",
      "provider_rate_limited",
      "rate_limited",
    ]);

    /**
     * Codes meaning "the server can't take this right now, but the device's
     * own engine might" (auth wall, config drift between the status route and
     * the STT route during a rolling deploy). Never dead-end the user on
     * these when a browser engine exists — the message would otherwise be
     * the generic "mic isn't working" notice even though the mic is fine.
     */
    const FALLBACK_TO_BROWSER_CODES = new Set([
      ...TRANSIENT_STT_CODES,
      "unauthorized",
      "voice_not_configured",
    ]);

    const launch = () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        noticeRef.current(micErrorMessage("default", locale));
        return;
      }

      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          streamRef.current = stream;
          const mimeType = pickRecorderMime();
          let rec: MediaRecorder;
          try {
            rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
          } catch {
            try {
              rec = new MediaRecorder(stream);
            } catch {
              cleanupStream();
              setListening(false);
              noticeRef.current(micErrorMessage("default", locale));
              return;
            }
          }
          recorderRef.current = rec;
          const chunks: Blob[] = [];

          rec.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
          };

          rec.onerror = () => {
            clearStopTimer();
            cleanupStream();
            setListening(false);
            noticeRef.current(micErrorMessage("default", locale));
          };

          rec.onstop = () => {
            clearStopTimer();
            cleanupStream();
            setListening(false);
            const type = rec.mimeType || mimeType || "audio/webm";
            const blob = new Blob(chunks, { type });
            // <~1KB is a click/room tone — treat it as silence.
            if (blob.size < 1200) {
              noticeRef.current(micErrorMessage("no-speech", locale));
              return;
            }
            transcribingRef.current = true;
            setTranscribing(true);
            const fd = new FormData();
            fd.append("audio", blob, type.includes("mp4") ? "speech.mp4" : "speech.webm");
            fd.append("locale", locale);
            fetch("/api/voice/stt", { method: "POST", body: fd })
              .then(async (res) => {
                const data = (await res.json().catch(() => null)) as {
                  text?: string;
                  error?: string;
                } | null;
                if (!res.ok) throw new ServerSttError(data?.error ?? "provider_error");
                return data;
              })
              .then((data) => {
                const text = (data?.text ?? "").trim();
                if (text) {
                  transcriptRef.current(text.slice(0, 300));
                } else {
                  noticeRef.current(micErrorMessage("no-speech", locale));
                }
              })
              .catch((err: unknown) => {
                const code = err instanceof ServerSttError ? err.code : "provider_error";
                // Cloud hiccup, auth wall, or config drift? Don't dead-end —
                // if the device has its own speech engine, transparently retry
                // with it.
                if (FALLBACK_TO_BROWSER_CODES.has(code) && getSrCtor()) {
                  noticeRef.current(
                    locale === "ar"
                      ? "سأحاول فهم كلامك بمحرك المتصفح بدلاً من ذلك…"
                      : "Retrying with your browser's speech engine instead…",
                  );
                  startBrowserListeningRef.current();
                  return;
                }
                noticeRef.current(serverSttErrorMessage(code, locale));
              })
              .finally(() => {
                transcribingRef.current = false;
                setTranscribing(false);
              });
          };

          try {
            rec.start();
          } catch {
            cleanupStream();
            setListening(false);
            return;
          }
          setListening(true);
          // Same safety net as the browser engine: never listen forever.
          stopTimerRef.current = window.setTimeout(() => {
            try {
              if (rec.state !== "inactive") rec.stop();
            } catch {
              /* ignore */
            }
          }, 12000);
        })
        .catch((e: unknown) => {
          setListening(false);
          const name = e instanceof Error ? e.name : "";
          if (name === "NotAllowedError" || name === "SecurityError") {
            noticeRef.current(micErrorMessage("not-allowed", locale));
          } else if (
            name === "NotFoundError" ||
            name === "OverconstrainedError" ||
            name === "NotReadableError"
          ) {
            noticeRef.current(micErrorMessage("audio-capture", locale));
          } else {
            noticeRef.current(micErrorMessage("default", locale));
          }
        });
    };

    // Same permission pre-check as the browser engine.
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      const permName = "microphone" as unknown as PermissionName;
      navigator.permissions
        .query({ name: permName })
        .then((st) => {
          if (st.state === "denied") {
            setListening(false);
            noticeRef.current(micErrorMessage("not-allowed", locale));
          } else {
            launch();
          }
        })
        .catch(() => launch());
    } else {
      launch();
    }
  }, [locale, stopSpeaking]);

  const startListening = useCallback(() => {
    if (srvVoiceRef.current?.stt) {
      startServerListening();
      return;
    }
    startBrowserListening();
  }, [startServerListening, startBrowserListening]);

  /* ---------------- lifecycle ---------------- */

  useEffect(() => {
    return () => {
      if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
      if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
      const el = audioRef.current;
      if (el) {
        try {
          el.pause();
        } catch {
          /* ignore */
        }
        el.removeAttribute("src");
      }
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      try {
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
      } catch {
        /* ignore */
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  return {
    voiceOn,
    toggleVoice,
    setBusy,
    speak,
    stopSpeaking,
    listening,
    interim,
    transcribing,
    sttAvailable,
    startListening,
    stopListening,
    localeVoices,
    selectedVoiceURI,
    changeVoice,
    serverTtsActive: (srvVoice?.ttsLocales ?? []).includes(locale),
  };
}
