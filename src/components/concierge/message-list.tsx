"use client";

/**
 * Concierge message list — bot/user messages, tool-result cards and suggested
 * actions. Pure rendering; state and voice live in the root component.
 */

import Link from "next/link";
import { ChevronLeft, Volume2 } from "lucide-react";
import type { ConciergeCard, ConciergeLocale } from "@/lib/concierge/types";
import { t, UI } from "./strings";

export interface ConciergeMessage {
  id: number;
  role: "user" | "bot";
  locale: ConciergeLocale;
  text: string;
  system?: boolean;
  /** Set on turns drafted/decided by the LLM escalation brain. */
  ai?: boolean;
  cards?: ConciergeCard[];
  actions?: ConciergeActionLite[];
}

export interface ConciergeActionLite {
  label: { ar: string; en: string };
  href: string;
}

function CatalogCardView({ card, locale }: { card: Extract<ConciergeCard, { type: "catalog" }>; locale: ConciergeLocale }) {
  return (
    <div className="wkc-card">
      <div className="wkc-card-h">
        <span>{card.heading[locale]}</span>
      </div>
      {card.items.map((item) => (
        <Link key={item.id + item.href} href={item.href} className="wkc-card-item">
          <span className="wkc-card-item-main">
            <span className="wkc-card-item-title">{item.title[locale]}</span>
            {item.meta && <span className="wkc-card-item-meta">{item.meta[locale]}</span>}
          </span>
          <ChevronLeft className="wkc-arrow" aria-hidden="true" />
        </Link>
      ))}
      {card.moreHref && card.moreLabel && (
        <Link href={card.moreHref} className="wkc-card-more">
          {card.moreLabel[locale]}
        </Link>
      )}
    </div>
  );
}

function StatusCardView({ card, locale }: { card: Extract<ConciergeCard, { type: "case_status" }>; locale: ConciergeLocale }) {
  return (
    <div className="wkc-card">
      <div className="wkc-status-head">
        <span className="wkc-status-kind">{card.kindLabel[locale]}</span>
        <span className={`wkc-chip wkc-chip-${card.statusTone}`}>
          <span className="wkc-dot" aria-hidden="true" />
          {card.statusLabel[locale]}
        </span>
      </div>
      <div className="wkc-ref" style={{ padding: "0.4rem 0.75rem 0" }}>
        {card.reference}
      </div>
      <ul className="wkc-status-details">
        {card.details.map((d, i) => (
          <li key={i}>{d[locale]}</li>
        ))}
      </ul>
      {card.href && card.hrefLabel && (
        <Link href={card.href} className="wkc-status-cta">
          {card.hrefLabel[locale]}
        </Link>
      )}
    </div>
  );
}

export function MessageList({
  messages,
  pending,
  onListen,
}: {
  messages: ConciergeMessage[];
  pending: boolean;
  onListen: (text: string, locale: ConciergeLocale) => void;
}) {
  return (
    <>
      {messages.map((m) =>
        m.role === "user" ? (
          <div key={m.id} className="wkc-msg wkc-msg-user" dir={m.locale === "ar" ? "rtl" : "ltr"}>
            <span className="wkc-msg-label">{t(UI.messages.youLabel, m.locale)}</span>
            <div className="wkc-bubble-user">{m.text}</div>
          </div>
        ) : (
          <div key={m.id} className="wkc-msg wkc-msg-bot" dir={m.locale === "ar" ? "rtl" : "ltr"}>
            {m.system ? (
              <span className="wkc-msg-label">{t(UI.messages.noticeLabel, m.locale)}</span>
            ) : (
              <span className="wkc-msg-label">
                {t(UI.messages.botLabel, m.locale)}
                {m.ai && <span className="wkc-ai-note">{t(UI.messages.aiLabel, m.locale)}</span>}
              </span>
            )}
            {m.system ? (
              <div className="wkc-bubble-system" role="status">
                {m.text}
              </div>
            ) : (
              <div className="wkc-bubble-bot">
                {m.text}
                {m.cards?.map((card, i) =>
                  card.type === "catalog" ? (
                    <CatalogCardView key={i} card={card} locale={m.locale} />
                  ) : (
                    <StatusCardView key={i} card={card} locale={m.locale} />
                  ),
                )}
                {m.actions && m.actions.length > 0 && (
                  <div className="wkc-actions">
                    {m.actions.map((a) => (
                      <Link key={a.href + a.label.en} href={a.href} className="wkc-action">
                        {a.label[m.locale]}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
            {!m.system && (
              <button
                type="button"
                className="wkc-listen-btn"
                onClick={() => onListen(m.text, m.locale)}
              >
                <Volume2 aria-hidden="true" />
                {t(UI.messages.listen, m.locale)}
              </button>
            )}
          </div>
        ),
      )}
      {pending && (
        <div className="wkc-typing" role="status" aria-label="…">
          <span />
          <span />
          <span />
        </div>
      )}
    </>
  );
}
