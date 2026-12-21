"use client";

import Image from "next/image";
import { useState, type MouseEvent } from "react";
import { Check, Maximize2, Share2 } from "lucide-react";
import type { InfographicItem } from "@/lib/infographics";
import {
  buildInfographicUrl,
  shareInfographic,
} from "@/lib/infographic-share";

const accentBg: Record<InfographicItem["accent"], string> = {
  blue: "bg-blue-50 text-blue-700",
  teal: "bg-teal-50 text-teal-700",
  gold: "bg-amber-50 text-amber-700",
  violet: "bg-violet-50 text-violet-700",
};

const LABELS = {
  ar: {
    enlarge: "اضغط للتكبير",
    share: "مشاركة",
    copied: "تم النسخ",
    readTime: (n: number) => `${n} دقائق`,
  },
  en: {
    enlarge: "Click to enlarge",
    share: "Share",
    copied: "Copied",
    readTime: (n: number) => `${n} min`,
  },
} as const;

type InfographicCardProps = {
  item: InfographicItem;
  locale: "ar" | "en";
  rank?: number;
  onOpen: (item: InfographicItem) => void;
};

export function InfographicCard({ item, locale, rank, onOpen }: InfographicCardProps) {
  const t = LABELS[locale];
  const [shared, setShared] = useState(false);

  const deepUrl = buildInfographicUrl(item.slug);

  const handleShare = async (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const result = await shareInfographic({
      title: item.title[locale],
      text: item.description[locale],
      url: deepUrl,
    });
    if (result === "copied") {
      setShared(true);
      window.setTimeout(() => setShared(false), 1800);
    }
  };

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="block w-full text-start focus-visible:outline-none"
        aria-label={`${t.enlarge}: ${item.title[locale]}`}
      >
        {/*
          Unified aspect-[9/16] frame for every card, regardless of the
          source image's native ratio. object-contain always shows the
          FULL infographic (nothing cropped off the edges) — any leftover
          space is simply letterboxed with the surrounding bg-ink-50.
        */}
        <div className="relative aspect-[9/16] w-full overflow-hidden bg-ink-50">
          <Image
            src={item.image}
            alt={item.title[locale]}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 767px) 50vw, 25vw"
            className="object-contain p-3 transition duration-500 group-hover:scale-[1.02]"
            loading="lazy"
          />

          {/* Category badge — top right */}
          <span className={`absolute top-3 right-3 rounded-full px-2.5 py-1 text-[10px] font-bold ${accentBg[item.accent]}`}>
            {item.categoryLabel[locale]}
          </span>

          {/* Rank badge — top left */}
          {rank && rank <= 3 ? (
            <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2 py-1 text-[10px] font-black text-ink-800 shadow-sm">
              #{rank}
            </span>
          ) : null}

          {/* Hover overlay */}
          <div className="absolute inset-0 hidden items-center justify-center bg-ink-950/0 transition duration-300 sm:flex sm:opacity-0 sm:group-hover:bg-ink-950/10 sm:group-hover:opacity-100">
            <span className="translate-y-2 rounded-full bg-white/95 px-3 py-2 text-xs font-bold text-brand-800 shadow-lg transition duration-300 group-hover:translate-y-0">
              <Maximize2 className="me-1.5 inline h-3.5 w-3.5" />
              {t.enlarge}
            </span>
          </div>
        </div>

        <div className="px-3 pt-3 pb-1">
          <h3 className="text-sm font-bold leading-6 text-ink-900 group-hover:text-brand-700 transition-colors">
            {item.title[locale]}
          </h3>
        </div>
      </button>

      <div className="mt-auto flex items-center justify-between border-t border-ink-100 px-3 py-2">
        <div className="flex items-center gap-3 text-[11px] font-semibold text-ink-400">
          <span>{t.readTime(item.readTime)}</span>
        </div>
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-ink-500 transition hover:bg-ink-50 hover:text-brand-700"
          aria-label={shared ? t.copied : t.share}
        >
          {shared ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
          {shared ? t.copied : t.share}
        </button>
      </div>
    </div>
  );
}
