"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Info,
  LayoutGrid,
  LifeBuoy,
  MessageSquare,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type { Dictionary, Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Home = Dictionary["home"];

export interface FaqEntry {
  id: string;
  q: string;
  a: string;
  cat: string;
}

type CatId = "all" | "start" | "billing" | "security" | "other";

const CATEGORIES: { id: CatId; icon: typeof LayoutGrid; ar: string; en: string }[] = [
  { id: "all", icon: LayoutGrid, ar: "الأسئلة الشائعة", en: "All questions" },
  { id: "start", icon: MessageSquare, ar: "البدء والاستخدام", en: "Getting started" },
  { id: "billing", icon: CreditCard, ar: "الفواتير والمدفوعات", en: "Billing & payments" },
  { id: "security", icon: ShieldCheck, ar: "الأمن والخصوصية", en: "Security & privacy" },
  { id: "other", icon: Info, ar: "معلومات أخرى", en: "Other info" },
];

/**
 * FAQ explorer — search + category sidebar + accordion, modelled on the
 * provided help-center design: light slate panel, white sidebar card,
 * teal-accented open state with a start-edge accent bar, and a
 * breadcrumb + dark navy CTA row at the bottom.
 */
export function FaqExplorer({ h, locale }: { h: Home; locale: Locale }) {
  const ar = locale === "ar";
  const ForwardIcon = ar ? ArrowLeft : ArrowRight;
  const CrumbSep = ar ? ChevronLeft : ChevronRight;

  const items: FaqEntry[] = useMemo(
    () => h.faq.map((f, i) => ({ id: `faq-${i}`, q: f.q, a: f.a, cat: f.cat })),
    [h.faq],
  );

  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<CatId>("all");
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(items[0] ? [items[0].id] : []),
  );

  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        if (cat !== "all" && item.cat !== cat) return false;
        if (!lower) return true;
        return (
          item.q.toLowerCase().includes(lower) ||
          item.a.toLowerCase().includes(lower)
        );
      }),
    [items, cat, lower],
  );

  // While searching, expand every match so answers are visible immediately.
  const effectiveOpen = useMemo(
    () => (trimmed ? new Set(filtered.map((f) => f.id)) : openIds),
    [trimmed, filtered, openIds],
  );

  const toggle = (id: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const selectCat = (id: CatId) => {
    setCat(id);
    // Keep an answer visible when switching categories: if nothing in the
    // newly selected category is open, expand its first item.
    const inCat = items.filter((item) => id === "all" || item.cat === id);
    const anyOpenInCat = inCat.some((item) => openIds.has(item.id));
    if (!anyOpenInCat && inCat[0]) {
      setOpenIds((prev) => new Set([...prev, inCat[0].id]));
    }
  };

  return (
    <div className="faq-explorer rounded-3xl border border-ink-200 bg-ink-50/70 p-4 sm:p-8">
      {/* Top controls: help-center pill + search box */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/questions"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-ink-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 transition-colors hover:border-accent-300 hover:text-accent-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
        >
          <LifeBuoy className="h-[18px] w-[18px] shrink-0 text-accent-600" />
          <span>{h.faqHelpCenter}</span>
        </Link>
        <div className="relative order-last w-full sm:order-none sm:max-w-md sm:flex-1">
          {!trimmed && (
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink-400"
            />
          )}
          {trimmed && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={h.faqClearSearch}
              className="absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-400 transition-colors hover:bg-ink-200/70 hover:text-ink-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={h.faqSearchPlaceholder}
            aria-label={h.faqSearchPlaceholder}
            className="w-full rounded-xl border border-transparent bg-ink-100 py-2.5 pe-10 ps-4 text-sm text-ink-900 placeholder:text-ink-400 outline-none transition-all duration-200 focus:border-accent-400 focus:bg-white focus:ring-4 focus:ring-accent-100"
          />
        </div>
      </div>

      {/* Heading */}
      <div className="mt-8">
        <h2 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
          {h.faqTitle}
        </h2>
        <p className="mt-3 text-base text-ink-600">{h.faqSubtitle}</p>
      </div>

      {/* Body: category sidebar + accordion */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8">
        <nav
          aria-label={ar ? "تصنيفات الأسئلة الشائعة" : "FAQ categories"}
          className="min-w-0 lg:sticky lg:top-24 lg:self-start lg:rounded-2xl lg:border lg:border-ink-200 lg:bg-white lg:p-3"
        >
          <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-col lg:overflow-visible lg:pb-0">
            {CATEGORIES.map((c) => {
              const active = cat === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCat(c.id)}
                  aria-pressed={active}
                  className={cn(
                    "flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors",
                    active
                      ? "bg-accent-50 text-accent-700"
                      : "text-ink-600 hover:bg-white hover:text-ink-900 lg:hover:bg-ink-100/70",
                  )}
                >
                  <c.icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0",
                      active ? "text-accent-600" : "text-ink-400",
                    )}
                  />
                  <span className="whitespace-nowrap">{ar ? c.ar : c.en}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="flex min-w-0 flex-col gap-3.5">
          {filtered.map((item) => {
            const isOpen = effectiveOpen.has(item.id);
            return (
              <div
                key={item.id}
                className={cn(
                  "relative rounded-xl border transition-all duration-200",
                  isOpen
                    ? "border-accent-200 bg-accent-50"
                    : "border-ink-200 bg-white hover:border-accent-300 hover:shadow-sm",
                )}
              >
                {isOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 start-0 w-1 rounded-full bg-accent-500"
                  />
                )}
                <button
                  type="button"
                  onClick={() => toggle(item.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start"
                >
                  <span className="text-[15px] font-semibold leading-6 text-ink-900">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-5 w-5 shrink-0 transition-transform duration-300",
                      isOpen ? "rotate-180 text-accent-600" : "text-ink-400",
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="animate-fade-in px-5 pb-5 text-sm leading-7 text-ink-700">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}

          {!filtered.length && (
            <div className="rounded-xl border border-dashed border-ink-200 bg-white px-5 py-10 text-center">
              <p className="text-sm text-ink-500">{h.faqNoResults}</p>
              {trimmed && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mt-3 text-sm font-semibold text-accent-700 underline-offset-4 hover:underline"
                >
                  {h.faqClearSearch}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Footer: breadcrumb + primary CTA */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-ink-200/80 pt-5">
        <nav
          aria-label={ar ? "مسار التنقل" : "Breadcrumb"}
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
        >
          <Link
            href="/"
            className="text-ink-500 transition-colors hover:text-accent-700"
          >
            {h.faqCrumbHome}
          </Link>
          <CrumbSep className="h-4 w-4 shrink-0 text-ink-300" />
          <span className="font-semibold text-ink-900">{h.faqCrumbCurrent}</span>
          <span className="text-ink-300">•</span>
          <Link
            href="/questions/ask"
            className="font-semibold text-accent-700 underline-offset-4 hover:underline"
          >
            {ar ? "اطرح سؤالك" : "Ask your question"}
          </Link>
          <span className="text-ink-300">•</span>
          <Link
            href="/legal/disclaimer"
            className="text-ink-600 transition-colors hover:text-ink-900"
          >
            {h.faqMoreLegal}
          </Link>
        </nav>
        <Link
          href="/auth/login"
          className="group inline-flex shrink-0 items-center gap-2 rounded-full bg-brand-800 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand-900/25 transition-all hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
        >
          {h.faqReadyCta}
          <ForwardIcon
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              ar ? "group-hover:-translate-x-1" : "group-hover:translate-x-1",
            )}
          />
        </Link>
      </div>
    </div>
  );
}
