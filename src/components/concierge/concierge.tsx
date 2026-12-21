"use client";

/**
 * Concierge — the AI Voice & Text Legal Aid Concierge.
 *
 * Successor of the Phase 1 SiteAssistant (the "digital receptionist"):
 * bilingual (MSA Arabic / English, auto-detected per message), voice-capable
 * (cloud-first STT/TTS with browser fallback — see use-voice.ts), and armed
 * with structured tools it executes against the platform:
 *
 *   filter_legal_services — deep-linked filtering of services, contract
 *                          templates and verified attorneys (+ live prices
 *                          via /api/services)
 *   track_case            — real-time status of the user's legal aid
 *                          requests / consultation bookings by reference
 *                          number (/api/concierge/track)
 *   open_document_wizard  — auto-opens drafting questionnaires and the
 *                          document review flow
 *   contact_provider      — booking / direct messaging / free Q&A channels
 *
 * The brain is deterministic and pure (src/lib/concierge/*) — zero
 * hallucination risk by design; the panel always shows the standing legal
 * disclaimer (informational aid + navigation, not attorney-client
 * representation).
 *
 * Rendering areas: shown on all public pages and citizen surfaces; hidden in
 * the professional back-offices (/admin, /attorney, /lawyer, /valet) and the
 * auth flows, exactly like the Phase 1 assistant.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Moon, Phone, PhoneOff, Scale, Sun, Volume2, VolumeX, X } from "lucide-react";
import { useLocale } from "@/lib/locale-provider";
import { useSession } from "@/lib/session-provider";
import { detectLanguage } from "@/lib/concierge/language";
import {
  buildServicesCatalogTurn,
  buildTrackResultTurn,
  buildWelcomeTurn,
  CONCIERGE_DISCLAIMER,
  QUICK_ACTIONS,
  resolveTurn,
  type LiveService,
} from "@/lib/concierge/engine";
import { AREA_TO_SERVICE_QUERY, ROUTES, type PracticeAreaId } from "@/lib/concierge/catalog";
import type {
  ConciergeLocale,
  ConciergeTurn,
  DialogContext,
  TrackResult,
} from "@/lib/concierge/types";
import { useConciergeVoice } from "./use-voice";
import { useLiveCall, type LiveCallErrorCode } from "./use-live-call";
import { MessageList, type ConciergeMessage } from "./message-list";
import { Composer } from "./composer";
import { t, UI } from "./strings";
import type { CaseState } from "@/lib/case-check/flow";
import { CATEGORY_QUESTIONS } from "@/lib/case-check/flow";
import type { CaseAnalysis } from "@/lib/case-check/analyze";
import {
  caseAnalysing,
  caseAnswerHint,
  caseCancelled,
  caseChooseFirst,
  caseError,
  caseIntro,
  caseOptions,
  formatAnalysis,
  formatSummary,
  isCaseTrigger,
  matchCategory,
  parseEditCommand,
  type CaseAction,
} from "./case-check-ui";
import "./concierge.css";

/* ---------------- check my case: client types + calls ---------------- */

type CaseStep = { kind: "text"; text: string } | { kind: "option"; action: CaseAction };

interface CaseResponse {
  state: CaseState;
  question?: { id: string; text: string } | null;
  summary?: Array<{ label: string; value: string }> | null;
  analysis?: CaseAnalysis;
}

/** Entry chip for the case check (typed text is matched by isCaseTrigger). */
const CASE_QUICK_LABEL = { ar: "افحص قضيتي", en: "Check my case" };

async function postCase(body: Record<string, unknown>, locale: ConciergeLocale): Promise<CaseResponse> {
  const res = await fetch("/api/case-check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, locale }),
  });
  if (!res.ok) throw new Error(`case_check_${res.status}`);
  return (await res.json()) as CaseResponse;
}

/** Back-office areas where a public concierge makes no sense. */
const HIDDEN_PREFIXES = ["/admin", "/app", "/lawyer", "/attorney", "/valet", "/auth", "/gate"];

const THEME_KEY = "wkc.theme";
const THREAD_KEY = "wkc.thread.v1";
const MAX_MESSAGES = 60;

/** Abort the brain call if it takes embarrassingly long. */
const BRAIN_TIMEOUT_MS = 12_000;

/**
 * Asks the LLM escalation brain (/api/concierge/chat) to resolve a turn the
 * deterministic engine marked `escalatable`. Returns null on any failure —
 * the caller then shows its already-computed deterministic fallback turn, so
 * the brain can only ever improve a turn, never block it.
 */
async function escalateTurnToBrain(
  text: string,
  locale: ConciergeLocale,
  history: ConciergeMessage[],
  context: DialogContext,
): Promise<ConciergeTurn | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BRAIN_TIMEOUT_MS);
  try {
    const res = await fetch("/api/concierge/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        text,
        locale,
        context,
        history: history
          .filter((m) => !m.system && m.text)
          .slice(-8)
          .map((m) => ({ role: m.role === "user" ? "user" : "assistant", text: m.text })),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { turn?: ConciergeTurn | null };
    const turn = data.turn;
    if (!turn || typeof turn.text !== "string" || !turn.text.trim()) return null;
    // Defense: a server turn must stay bilingual-safe (locale known).
    if (turn.locale !== "ar" && turn.locale !== "en") return null;
    return turn;
  } catch {
    return null; // timeout / network / abort — deterministic fallback shows
  } finally {
    clearTimeout(timer);
  }
}

type ThemeMode = "light" | "dark";

interface StoredThread {
  messages: ConciergeMessage[];
  context: DialogContext;
  locale: ConciergeLocale;
  nextId: number;
}

export function Concierge() {
  const pathname = usePathname();
  const router = useRouter();
  const { locale: siteLocale } = useLocale();
  const { user: sessionUser } = useSession();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ConciergeMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  /** Active conversation language — auto-detected from the user's messages. */
  const [activeLocale, setActiveLocale] = useState<ConciergeLocale>(siteLocale === "en" ? "en" : "ar");
  const [dialogContext, setDialogContext] = useState<DialogContext>({});
  const [theme, setTheme] = useState<ThemeMode>("light");

  const idRef = useRef(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef(false);
  const navTimerRef = useRef<number | null>(null);
  /** True while a live voice call owns the audio path (mic + speakers). */
  const callActiveRef = useRef(false);
  /** Ids of the in-progress live transcript bubbles (caller / bot). */
  const liveIdsRef = useRef<{ user: number | null; bot: number | null }>({ user: null, bot: null });
  const liveStopRef = useRef<() => Promise<void>>(async () => undefined);

  // Site gate: the assistant (icon + panel) is only for verified,
  // logged-in users. Logged-out visitors get no widget at all — its APIs
  // are middleware-gated too, but the deterministic engine runs client-side,
  // so hiding the UI is what actually prevents logged-out interaction.
  const hidden = !sessionUser?.isVerified || (HIDDEN_PREFIXES.some((p) => pathname?.startsWith(p)) ?? false);

  /* ---------------- voice pipeline ---------------- */

  const speakRef = useRef<(text: string, opts?: { force?: boolean }) => void>(() => undefined);
  const activeLocaleRef = useRef(activeLocale);

  const pushMessage = useCallback((msg: ConciergeMessage) => {
    setMessages((m) => [...m.slice(-(MAX_MESSAGES - 1)), msg]);
  }, []);

  const voice = useConciergeVoice({
    locale: activeLocale,
    onTranscript: (text) => {
      void handleSendRef.current(text);
    },
    onNotice: (text) => {
      pushMessage({
        id: idRef.current++,
        role: "bot",
        locale: activeLocaleRef.current,
        text,
        system: true,
      });
    },
  });

  // Keep speak() reachable from the async send pipeline without re-creating
  // the whole pipeline on every voice-state change.
  useEffect(() => {
    speakRef.current = voice.speak;
  }, [voice.speak]);

  useEffect(() => {
    activeLocaleRef.current = activeLocale;
  }, [activeLocale]);

  // Before any conversation starts, the panel chrome follows the site locale.
  useEffect(() => {
    if (messages.length === 0) {
      setActiveLocale(siteLocale === "en" ? "en" : "ar");
    }
  }, [siteLocale, messages.length]);

  /* ---------------- theme (widget-scoped light/dark) ---------------- */

  useEffect(() => {
    let initial: ThemeMode = "light";
    try {
      const stored = localStorage.getItem(THEME_KEY);
      if (stored === "light" || stored === "dark") {
        initial = stored;
      } else if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
        initial = "dark";
      }
    } catch {
      /* storage unavailable → light */
    }
    setTheme(initial);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
  };

  /* ---------------- thread persistence (survives wizard navigation) ---------------- */

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(THREAD_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredThread;
      if (Array.isArray(parsed.messages) && parsed.messages.length) {
        setMessages(parsed.messages);
        idRef.current = parsed.nextId ?? parsed.messages.length + 1;
        setDialogContext(parsed.context ?? {});
        if (parsed.locale === "ar" || parsed.locale === "en") setActiveLocale(parsed.locale);
      }
    } catch {
      /* corrupted thread → fresh start */
    }
  }, []);

  useEffect(() => {
    if (messages.length === 0) return;
    try {
      const thread: StoredThread = {
        messages: messages.slice(-MAX_MESSAGES),
        context: dialogContext,
        locale: activeLocale,
        nextId: idRef.current,
      };
      sessionStorage.setItem(THREAD_KEY, JSON.stringify(thread));
    } catch {
      /* storage full/unavailable — the thread just won't survive navigation */
    }
  }, [messages, dialogContext, activeLocale]);

  /* ---------------- the send pipeline ---------------- */

  const pushTurn = useCallback((turn: ConciergeTurn, opts?: { speak?: boolean }) => {
    pushMessage({
      id: idRef.current++,
      role: "bot",
      locale: turn.locale,
      text: turn.text,
      system: turn.system,
      cards: turn.cards,
      actions: turn.actions,
      ai: turn.ai,
    });
    // While a live call is active the call itself speaks — never double up.
    if (opts?.speak !== false && !callActiveRef.current) speakRef.current(turn.text);
  }, [pushMessage]);

  const executeTrack = useCallback(
    async (reference: string, locale: ConciergeLocale): Promise<string> => {
      let result: TrackResult = { kind: "error" };
      try {
        const res = await fetch("/api/concierge/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference }),
        });
        if (res.status === 401) {
          result = { kind: "auth_required" };
        } else if (res.ok) {
          result = (await res.json()) as TrackResult;
        }
      } catch {
        result = { kind: "error" };
      }
      const turn = buildTrackResultTurn(result, reference, locale);
      pushTurn(turn);
      return turn.text;
    },
    [pushTurn],
  );

  const executeServicesFetch = useCallback(
    async (area: string | undefined, locale: ConciergeLocale): Promise<string> => {
      try {
        const serviceArea = area ? AREA_TO_SERVICE_QUERY[area as PracticeAreaId] : undefined;
        const qs = serviceArea ? `?practiceAreaSlug=${encodeURIComponent(serviceArea)}` : "";
        const res = await fetch(`/api/services${qs}`, { cache: "no-store" });
        if (!res.ok) throw new Error("services-unavailable");
        const data = (await res.json()) as { services?: LiveService[] };
        const turn = buildServicesCatalogTurn(data.services ?? [], locale);
        pushTurn(turn);
        return turn.text;
      } catch {
        const text =
          locale === "ar"
            ? "تعذّر جلب الخدمات الآن — يمكنك استعراضها مباشرة من صفحة الخدمات."
            : "Couldn't fetch the services right now — you can browse them directly on the services page.";
        pushMessage({ id: idRef.current++, role: "bot", locale, text, system: true });
        return text;
      }
    },
    [pushTurn, pushMessage],
  );

  /**
   * Runs a turn's tool call. Resolves with a short plain-text summary of the
   * outcome (used as the tool result for a live voice call), or null when
   * there was nothing to execute.
   */
  const executeTool = useCallback(
    async (turn: ConciergeTurn): Promise<string | null> => {
      const call = turn.toolCall;
      if (!call) return null;
      switch (call.name) {
        case "track_case":
          return executeTrack(call.args.reference, turn.locale);
        case "filter_legal_services":
          if (call.args.kind === "services") {
            return executeServicesFetch(call.args.practiceArea, turn.locale);
          }
          return null;
        case "open_document_wizard": {
          // Auto-open: the user asked for the wizard — navigate after a beat
          // so the explanation is visible (and spoken) first. A live call
          // ends with the navigation (the panel closes).
          const href =
            call.args.target === "document_analysis"
              ? ROUTES.intake
              : `${ROUTES.contracts}/${call.args.target}/generate`;
          if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);
          const delay = callActiveRef.current ? 3500 : 900;
          navTimerRef.current = window.setTimeout(() => {
            void liveStopRef.current();
            setOpen(false);
            router.push(href);
          }, delay);
          return turn.text;
        }
        case "contact_provider":
          // No auto action — the user chooses the channel from the card.
          return null;
      }
      return null;
    },
    [executeTrack, executeServicesFetch, router],
  );

  /* ---------------- live voice call ---------------- */

  /** Streams a transcript chunk into the current caller/bot bubble. */
  const upsertLiveText = useCallback((role: "user" | "assistant", chunk: string) => {
    const key = role === "user" ? "user" : "bot";
    const other = key === "user" ? "bot" : "user";
    liveIdsRef.current[other] = null;
    const existing = liveIdsRef.current[key];
    if (existing === null) {
      const text = chunk.trimStart();
      if (!text) return;
      const id = idRef.current++;
      liveIdsRef.current[key] = id;
      const locale = detectLanguage(text, activeLocaleRef.current);
      if (key === "user") setActiveLocale(locale);
      setMessages((m) => [...m.slice(-(MAX_MESSAGES - 1)), { id, role: key, locale, text }]);
    } else {
      setMessages((m) =>
        m.map((x) => {
          if (x.id !== existing) return x;
          const text = x.text + chunk;
          return { ...x, text, locale: detectLanguage(text, x.locale) };
        }),
      );
    }
  }, []);

  const handleLiveToolCall = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
      const res = await fetch("/api/voice/live-tool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, args, locale: activeLocaleRef.current }),
      });
      if (!res.ok) {
        return { error: "That action isn't available. Offer the on-screen links instead." };
      }
      const data = (await res.json()) as {
        turn?: ConciergeTurn;
        kind?: string;
        loginRequired?: boolean;
        error?: string;
        remainingFree?: number | null;
        found?: boolean;
        results?: unknown[];
      };

      // Law-library lookups (RAG): answer data goes straight back to the model.
      if (data.kind === "law") {
        if (data.loginRequired) {
          const L = activeLocaleRef.current;
          pushMessage({
            id: idRef.current++,
            role: "bot",
            locale: L,
            text: t(UI.call.loginForLaw, L),
            system: true,
            actions: [{ label: { ar: "تسجيل الدخول", en: "Sign in" }, href: ROUTES.login }],
          });
          return {
            error: "login_required",
            note: "The caller used their free law lookups. Tell them warmly they need to sign in to continue; the sign-in link is on screen. Do not call the law tools again.",
          };
        }
        if (data.error) {
          return { error: "The law library is unavailable right now. Say so and suggest asking a lawyer through the platform." };
        }
        return {
          found: data.found ?? false,
          results: data.results ?? [],
          note: "Answer ONLY from these results: name the law and article, explain in plain spoken language in one to three short sentences, and say this is general information, not legal advice. If found is false, say you could not find it in the platform's legal library.",
        };
      }

      const turn = data.turn;
      if (!turn) return { error: "That action isn't available." };

      // Cards / links go on screen; the call itself says the words.
      if (turn.cards?.length || turn.actions?.length) pushTurn(turn, { speak: false });
      const summary = turn.toolCall ? await executeTool(turn) : null;
      return {
        result: summary ?? turn.text,
        note: "Details and links are shown on screen. Tell the caller in one or two short sentences what you found or did.",
      };
    },
    [executeTool, pushTurn, pushMessage],
  );

  const handleLiveError = useCallback(
    (code: LiveCallErrorCode, detail?: string) => {
      const base = t(UI.call.errors[code], activeLocaleRef.current);
      pushMessage({
        id: idRef.current++,
        role: "bot",
        locale: activeLocaleRef.current,
        // Technical detail (e.g. "SecurityError: …") helps diagnose a failing device.
        text: code === "generic" && detail ? `${base} [${detail}]` : base,
        system: true,
      });
    },
    [pushMessage],
  );

  const live = useLiveCall({
    locale: activeLocale,
    onText: upsertLiveText,
    onTurnComplete: () => {
      liveIdsRef.current = { user: null, bot: null };
    },
    onToolCall: handleLiveToolCall,
    onError: handleLiveError,
  });
  const callActive = live.status !== "idle";

  useEffect(() => {
    callActiveRef.current = callActive;
    liveStopRef.current = live.stop;
    if (!callActive) liveIdsRef.current = { user: null, bot: null };
  }, [callActive, live.stop]);

  const startCall = useCallback(() => {
    // The call owns the audio path: silence the legacy mic + spoken replies.
    voice.stopListening();
    voice.stopSpeaking();
    callActiveRef.current = true;
    void live.start();
  }, [voice, live]);

  /* ---------------- check my case (guided, panel-scoped) ---------------- */

  const [caseState, setCaseStateRaw] = useState<CaseState | null>(null);
  const caseStateRef = useRef<CaseState | null>(null);
  const setCaseState = useCallback((s: CaseState | null) => {
    caseStateRef.current = s;
    setCaseStateRaw(s);
  }, []);

  const caseStep = useCallback(
    async (step: CaseStep) => {
      const locale = activeLocaleRef.current;
      const say = (text: string, speakText?: string) => {
        pushMessage({ id: idRef.current++, role: "bot", locale, text });
        if (voice.voiceOn) voice.speak(speakText ?? text);
      };
      const runAnalysis = async (state: CaseState) => {
        say(caseAnalysing(locale));
        const res = await postCase({ action: "analyze", state }, locale);
        if (res.analysis) {
          const body = formatAnalysis(res.analysis, locale);
          // Voice gets only the headline; the full report stays in writing.
          say(body, body.split("\n")[0]);
        }
        setCaseState(null);
      };

      pendingRef.current = true;
      setPending(true);
      voice.setBusy(true);
      try {
        const cur = caseStateRef.current;
        if (!cur) {
          // Not running yet: only the trigger text starts the check.
          if (step.kind === "text" && isCaseTrigger(step.text)) {
            const r = await postCase({ action: "start" }, locale);
            setCaseState(r.state);
            say(caseIntro(locale));
          }
          return;
        }

        if (step.kind === "option") {
          const a = step.action;
          if (a.type === "cancel") {
            setCaseState(null);
            say(caseCancelled(locale));
            return;
          }
          if (a.type === "analyze") {
            await runAnalysis(cur);
            return;
          }
          if (a.type === "confirm") {
            const r = await postCase({ action: "confirm", state: cur }, locale);
            setCaseState(r.state);
            await runAnalysis(r.state);
            return;
          }
          // category button
          const r = await postCase({ action: "category", value: a.value, state: cur }, locale);
          setCaseState(r.state);
          if (r.question) say(r.question.text);
          return;
        }

        // Typed text while the check runs.
        if (cur.stage === "category") {
          const c = matchCategory(step.text);
          if (!c) {
            say(caseChooseFirst(locale));
            return;
          }
          const r = await postCase({ action: "category", value: c, state: cur }, locale);
          setCaseState(r.state);
          if (r.question) say(r.question.text);
          return;
        }
        if (cur.stage === "questions") {
          const r = await postCase({ action: "answer", value: step.text, state: cur }, locale);
          setCaseState(r.state);
          if (r.question) say(r.question.text);
          else if (r.summary) say(formatSummary(r.summary, locale));
          return;
        }
        if (cur.stage === "summary") {
          const edit = parseEditCommand(step.text);
          const q = edit && cur.category ? CATEGORY_QUESTIONS[cur.category][edit.index - 1] : undefined;
          if (!edit || !q) {
            say(caseAnswerHint(locale));
            return;
          }
          const r = await postCase({ action: "edit", questionId: q.id, value: edit.value, state: cur }, locale);
          setCaseState(r.state);
          if (r.summary) say(formatSummary(r.summary, locale));
          return;
        }
        // confirmed: only the buttons move the check forward.
        say(caseAnswerHint(locale));
      } catch {
        say(caseError(locale));
      } finally {
        pendingRef.current = false;
        setPending(false);
        voice.setBusy(false);
      }
    },
    [pushMessage, setCaseState, voice],
  );

  const handleSend = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, 300);
      if (!text || pendingRef.current) return;

      // While a case check runs (or when the user asks for one), the text
      // belongs to the guided flow, not to the general brain.
      if (caseStateRef.current || isCaseTrigger(text)) {
        voice.stopListening();
        pushMessage({
          id: idRef.current++,
          role: "user",
          locale: detectLanguage(text, activeLocaleRef.current),
          text,
        });
        setInput("");
        await caseStep({ kind: "text", text });
        return;
      }

      voice.stopListening();
      const userLocale = detectLanguage(text, activeLocaleRef.current);
      pushMessage({ id: idRef.current++, role: "user", locale: userLocale, text });
      setInput("");
      pendingRef.current = true;
      setPending(true);
      voice.setBusy(true);

      // Resolve the turn with the pure engine (small delay keeps the rhythm
      // natural without slowing the user down).
      await new Promise((r) => window.setTimeout(r, 420));

      const localTurn = resolveTurn({
        text,
        fallbackLocale: activeLocaleRef.current,
        context: dialogContext,
      });

      setActiveLocale(localTurn.locale);

      // LLM escalation: when the deterministic engine has no good answer
      // (nothing matched / a long free-form legal question), ask the brain
      // to draft a reply or decide a tool call. While it thinks, the typing
      // indicator stays up; on any failure the deterministic turn below
      // is shown instead, so escalation can only improve the turn.
      let turn = localTurn;
      if (localTurn.escalatable) {
        const escalated = await escalateTurnToBrain(text, localTurn.locale, messages, dialogContext);
        if (escalated) turn = escalated;
      }

      pushTurn(turn);
      setDialogContext(turn.context);

      pendingRef.current = false;
      setPending(false);
      voice.setBusy(false);

      if (turn.toolCall) executeTool(turn);
    },
    [dialogContext, executeTool, pushMessage, pushTurn, voice, messages, caseStep],
  );

  const handleSendRef = useRef(handleSend);
  useEffect(() => {
    handleSendRef.current = handleSend;
  }, [handleSend]);

  /* ---------------- panel open/close ---------------- */

  const openPanel = useCallback(() => {
    setOpen(true);
    if (messages.length === 0) {
      const turn = buildWelcomeTurn(activeLocaleRef.current);
      pushTurn(turn);
    }
    window.setTimeout(() => inputRef.current?.focus(), 240);
  }, [messages.length, pushTurn]);

  const closePanel = useCallback(() => {
    setOpen(false);
    void live.stop();
    voice.stopListening();
    voice.stopSpeaking();
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }
    window.setTimeout(() => fabRef.current?.focus(), 0);
  }, [voice, live]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closePanel]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending, open]);

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);
    };
  }, []);

  if (hidden) return null;

  const L = activeLocale;
  const voiceSelectValue =
    voice.localeVoices.find((v) => v.voiceURI === voice.selectedVoiceURI)?.voiceURI ??
    voice.localeVoices[0]?.voiceURI ??
    "";

  return (
    <div className="wkc-root" data-theme={theme}>
      <button
        ref={fabRef}
        type="button"
        className="wkc-fab"
        onClick={openPanel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t(UI.launcher.open, L)}
        style={open ? { display: "none" } : undefined}
      >
        <Scale aria-hidden="true" />
        <span>{t(UI.launcher.label, L)}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={t(UI.panel.label, L)}
          dir={L === "ar" ? "rtl" : "ltr"}
          className="wkc-panel"
        >
          {/* Header */}
          <div className="wkc-header">
            <span className="wkc-mark">
              <Scale aria-hidden="true" />
            </span>
            <div className="wkc-heading">
              <p className="wkc-title">{t(UI.panel.title, L)}</p>
              <p className="wkc-sub">{t(UI.panel.sub, L)}</p>
            </div>
            <button
              type="button"
              className="wkc-iconbtn"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? t(UI.panel.theme.toLight, L) : t(UI.panel.theme.toDark, L)}
            >
              {theme === "dark" ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="wkc-iconbtn"
              onClick={voice.toggleVoice}
              disabled={callActive}
              aria-pressed={voice.voiceOn}
              aria-label={voice.voiceOn ? t(UI.panel.voice.on, L) : t(UI.panel.voice.off, L)}
            >
              {voice.voiceOn ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
            </button>
            <button type="button" className="wkc-iconbtn" onClick={closePanel} aria-label={t(UI.panel.close, L)}>
              <X aria-hidden="true" />
            </button>
          </div>

          {/* Voice settings (only while spoken replies are on) */}
          {voice.voiceOn && (
            <div className="wkc-voices">
              {voice.serverTtsActive ? (
                <p>{t(UI.panel.voice.cloud, L)}</p>
              ) : voice.localeVoices.length > 0 ? (
                <>
                  <Volume2 aria-hidden="true" style={{ width: 14, height: 14, flexShrink: 0 }} />
                  <select
                    value={voiceSelectValue}
                    onChange={(e) => voice.changeVoice(e.target.value)}
                    aria-label={t(UI.panel.voice.picker, L)}
                  >
                    {voice.localeVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <p>{t(UI.panel.voice.none, L)}</p>
              )}
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="wkc-log" aria-live="polite">
            <MessageList messages={messages} pending={pending} onListen={(text) => {
                if (!callActive) voice.speak(text, { force: true });
              }} />
          </div>

          {/* Quick actions */}
          <div className="wkc-quick">
            {caseState
              ? caseOptions(caseState).map((o) => (
                  <button
                    key={o.action.type === "category" ? `cat-${o.action.value}` : o.action.type}
                    type="button"
                    className="wkc-quick-btn"
                    disabled={pending}
                    onClick={() => void caseStep({ kind: "option", action: o.action })}
                  >
                    {o.label[L]}
                  </button>
                ))
              : [CASE_QUICK_LABEL, ...QUICK_ACTIONS].map((qa) => (
              <button
                key={qa.en}
                type="button"
                className="wkc-quick-btn"
                disabled={callActive}
                onClick={() => void handleSend(qa[L])}
              >
                {qa[L]}
              </button>
            ))}
          </div>

          {/* Hands-free live voice call */}
          {live.supported && (
            <div
              className="wkc-call"
              data-state={live.status === "connecting" ? "connecting" : live.speaking ? "speaking" : "listening"}
            >
              {live.status === "idle" ? (
                <button type="button" className="wkc-call-btn" onClick={startCall}>
                  <Phone aria-hidden="true" />
                  {t(UI.call.start, L)}
                </button>
              ) : (
                <>
                  <p className="wkc-call-state" role="status" aria-live="polite">
                    <span className="wkc-call-dot" aria-hidden="true" />
                    <span>
                      {live.status === "connecting"
                        ? t(UI.call.connecting, L)
                        : live.speaking
                          ? t(UI.call.speaking, L)
                          : t(UI.call.listening, L)}
                    </span>
                  </p>
                  <button type="button" className="wkc-call-end" onClick={() => void live.stop()}>
                    <PhoneOff aria-hidden="true" />
                    {t(UI.call.end, L)}
                  </button>
                </>
              )}
            </div>
          )}

          {/* Live listening / transcribing strip */}
          {(voice.listening || voice.transcribing) && (
            <div role="status" className="wkc-live">
              <span className="wkc-live-dot" aria-hidden="true" />
              <span className="wkc-live-text">
                {voice.listening
                  ? voice.interim || t(UI.composer.listening, L)
                  : t(UI.composer.transcribing, L)}
              </span>
            </div>
          )}

          {/* Composer */}
          <Composer
            locale={L}
            value={input}
            onChange={setInput}
            onSubmit={(text) => void handleSend(text)}
            micAvailable={voice.sttAvailable && !callActive}
            listening={voice.listening}
            transcribing={voice.transcribing}
            onMicClick={voice.listening || voice.transcribing ? voice.stopListening : voice.startListening}
            inputRef={inputRef}
          />

          {/* Standing legal disclaimer */}
          <p className="wkc-footer">
            {CONCIERGE_DISCLAIMER[L]}
            <Link href={ROUTES.legalDisclaimer}> {t(UI.disclaimerLink, L)}</Link>
          </p>
        </div>
      )}
    </div>
  );
}
