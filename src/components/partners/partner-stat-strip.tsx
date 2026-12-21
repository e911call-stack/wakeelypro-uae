"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Briefcase, Languages, Scale } from "lucide-react";

export type PartnerStatIcon = "scale" | "briefcase" | "book" | "languages";

export interface PartnerStatItem {
  icon: PartnerStatIcon;
  value: number;
  /** Renders "23+" in AR and "+23" in EN (locale decided by the parent). */
  plus?: boolean;
  /** Locale-resolved label and supporting line (server side). */
  label: string;
  sub: string;
}

const ICONS: Record<PartnerStatIcon, typeof Scale> = {
  scale: Scale,
  briefcase: Briefcase,
  book: BookOpen,
  languages: Languages,
};

/**
 * Stats strip that counts up when scrolled into view.
 *
 * - SSR / no-JS: the final values are rendered — nothing depends on JS.
 * - JS: if the strip sits below the fold at mount, the counters are reset
 *   to 0 (off-screen, so the reset is invisible) and eased from 0 to the
 *   final value the moment the strip enters the viewport.
 * - prefers-reduced-motion: the counters stay at their final values.
 */
export function PartnerStatStrip({
  stats,
  locale,
}: {
  stats: PartnerStatItem[];
  locale: "ar" | "en";
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  // null = not yet observed (SSR + first paint): show final values.
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;

    // Already on screen (hero-straddling strip on tall viewports): leave the
    // final values in place — the section's entrance animation carries it.
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) return;

    setProgress(0);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        const duration = 1500;
        const t0 = performance.now();
        const tick = (now: number) => {
          const linear = Math.min(1, (now - t0) / duration);
          const eased = 1 - Math.pow(1 - linear, 3); // easeOutCubic
          setProgress(eased);
          if (linear < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={wrapRef}
      className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4"
    >
      {stats.map((s) => {
        const Icon = ICONS[s.icon];
        const n = Math.round((progress ?? 1) * s.value);
        const display = s.plus
          ? locale === "ar"
            ? `${n}+`
            : `+${n}`
          : `${n}`;
        return (
          <div
            key={s.label}
            className="group relative overflow-hidden rounded-2xl border border-ink-200/70 bg-white p-5 text-center shadow-[0_18px_45px_-22px_rgba(6,26,46,0.35)] transition-transform duration-500 hover:-translate-y-1 sm:p-6"
          >
            {/* Gold hairline crown */}
            <span
              aria-hidden="true"
              className="absolute inset-x-4 top-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-[#e0b95c] to-transparent"
            />
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-700 text-[#e0b95c] shadow-[0_10px_24px_-10px_rgba(15,59,102,0.6)] ring-1 ring-[#e0b95c]/40">
              <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <p
              dir="ltr"
              className="mt-3 font-display text-4xl font-black leading-none text-ink-900"
            >
              {display}
            </p>
            <p className="mt-2 text-sm font-bold leading-snug text-brand-700">
              {s.label}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-500">{s.sub}</p>
          </div>
        );
      })}
    </div>
  );
}
