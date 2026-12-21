"use client";

/**
 * Concierge composer — text input + microphone + send, plus the quick-action
 * row. The mic button only renders when at least one speech engine (cloud or
 * browser) is available. Touch targets are 44px (WCAG 2.5.5 AAA-adjacent).
 */

import { Mic, Send, Square } from "lucide-react";
import type { RefObject } from "react";
import type { ConciergeLocale } from "@/lib/concierge/types";
import { t, UI } from "./strings";

export function Composer({
  locale,
  value,
  onChange,
  onSubmit,
  micAvailable,
  listening,
  transcribing,
  onMicClick,
  inputRef,
}: {
  locale: ConciergeLocale;
  value: string;
  onChange: (v: string) => void;
  onSubmit: (text: string) => void;
  micAvailable: boolean;
  listening: boolean;
  transcribing: boolean;
  onMicClick: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const placeholder = transcribing
    ? t(UI.composer.transcribing, locale)
    : listening
      ? t(UI.composer.listening, locale)
      : t(UI.composer.placeholder, locale);

  return (
    <form
      className="wkc-composer"
      onSubmit={(e) => {
        e.preventDefault();
        const text = value.trim();
        if (text) onSubmit(text.slice(0, 300));
      }}
    >
      <input
        ref={inputRef}
        className="wkc-input"
        type="text"
        dir="auto"
        value={value}
        maxLength={300}
        placeholder={placeholder}
        aria-label={t(UI.composer.placeholder, locale)}
        onChange={(e) => onChange(e.target.value)}
      />
      {micAvailable && (
        <button
          type="button"
          className={`wkc-mic${listening ? " is-listening" : ""}`}
          onClick={onMicClick}
          disabled={transcribing}
          aria-label={listening ? t(UI.composer.stopRecording, locale) : t(UI.composer.speak, locale)}
          aria-pressed={listening}
        >
          {listening ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
        </button>
      )}
      <button
        type="submit"
        className="wkc-send"
        disabled={!value.trim()}
        aria-label={t(UI.composer.send, locale)}
      >
        <Send aria-hidden="true" />
      </button>
    </form>
  );
}
