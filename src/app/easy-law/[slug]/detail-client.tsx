"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Share2, Copy, Check, Loader2, Clock, Tag, ArrowUpLeft } from "lucide-react";
import { useLocale } from "@/lib/locale-provider";
import type { InfographicItem } from "@/lib/infographics";
import {
  copyToClipboard,
  shareInfographicImage,
} from "@/lib/infographic-share";

type Props = { item: InfographicItem };

const LABELS = {
  ar: {
    back: "العودة للشروحات",
    shareImage: "شارك الصورة",
    sharing: "جارٍ التحضير...",
    downloaded: "تم التحميل",
    copyLink: "نسخ الرابط",
    copied: "تم النسخ",
    readTime: (n: number) => `${n} دقائق قراءة`,
    disclaimer:
      "هذا الشرح للتوعية العامة ولا يُغني عن مراجعة النص القانوني النافذ أو استشارة محامٍ مرخّص.",
    ctaAnalyze: "حلّل حالتك",
    ctaLawyer: "ابحث عن محامٍ",
    ctaTitle: "تحتاج تطبيقاً على حالتك؟",
    ctaDesc: "حوّل ما قرأته إلى خطوات عملية عبر الاستشارة الذكية أو اطلب محامياً متخصصاً.",
  },
  en: {
    back: "Back to library",
    shareImage: "Share Image",
    sharing: "Preparing...",
    downloaded: "Downloaded",
    copyLink: "Copy Link",
    copied: "Copied",
    readTime: (n: number) => `${n} min read`,
    disclaimer:
      "This infographic is for general awareness only. It does not replace consulting the applicable law or a licensed attorney.",
    ctaAnalyze: "Analyze your case",
    ctaLawyer: "Find a lawyer",
    ctaTitle: "Need this applied to your case?",
    ctaDesc: "Turn what you just read into practical steps with smart consultation or a specialist lawyer.",
  },
};

type ShareStatus = "idle" | "sharing" | "downloaded";

export function InfographicDetailClient({ item }: Props) {
  const { locale } = useLocale();
  const t = LABELS[locale];

  const [copied, setCopied] = useState(false);
  const [shareStatus, setShareStatus] = useState<ShareStatus>("idle");

  const pageUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/easy-law/${item.slug}`
      : `/easy-law/${item.slug}`;

  const copyLink = async () => {
    const ok = await copyToClipboard(pageUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const shareImage = async () => {
    setShareStatus("sharing");
    const result = await shareInfographicImage({
      imageUrl: item.image,
      fileName: `${item.slug}.webp`,
      title: item.title[locale],
      text: item.description[locale],
      linkUrl: pageUrl,
    });
    if (result === "downloaded") {
      setShareStatus("downloaded");
      window.setTimeout(() => setShareStatus("idle"), 1800);
    } else {
      setShareStatus("idle");
    }
  };

  return (
    <>
      {/* Back link */}
      <Link
        href="/library?tab=understand"
        className="group inline-flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-500 transition hover:bg-ink-50 hover:text-ink-900"
      >
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        {t.back}
      </Link>

      {/* ── Desktop: side-by-side layout ── */}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start lg:gap-12">
        {/* Left column — infographic image (sticky on desktop) */}
        <div className="lg:sticky lg:top-28">
          <div className="relative mx-auto max-w-sm overflow-hidden rounded-3xl border border-ink-200/80 bg-ink-50 shadow-lg sm:max-w-md">
            <div className="relative aspect-[9/16] w-full">
              <Image
                src={item.image}
                alt={item.title[locale]}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 448px, (max-width: 1024px) 512px, 380px"
                className="object-contain"
                priority
              />
            </div>
          </div>
        </div>

        {/* Right column — text & actions (scrollable) */}
        <div className="lg:min-w-0">
          {/* Meta bar */}
          <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 pb-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3.5 py-1.5 text-xs font-bold text-brand-700">
              <Tag className="h-3 w-3" />
              {item.categoryLabel[locale]}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-400">
              <Clock className="h-3 w-3" />
              {t.readTime(item.readTime)}
            </span>
          </div>

          {/* Title */}
          <h1 className="mt-5 text-2xl font-black leading-tight text-ink-950 sm:text-3xl lg:text-[2rem] lg:leading-[1.35]">
            {item.title[locale]}
          </h1>

          {/* Description */}
          <p className="mt-4 text-[15px] leading-8 text-ink-600 sm:text-base sm:leading-9">
            {item.description[locale]}
          </p>

          {/* Share / Copy actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={shareImage}
              disabled={shareStatus === "sharing"}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.97] disabled:opacity-50"
            >
              {shareStatus === "sharing" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : shareStatus === "downloaded" ? (
                <Check className="h-4 w-4" />
              ) : (
                <Share2 className="h-4 w-4" />
              )}
              {shareStatus === "sharing"
                ? t.sharing
                : shareStatus === "downloaded"
                  ? t.downloaded
                  : t.shareImage}
            </button>

            <button
              type="button"
              onClick={copyLink}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-ink-200 bg-white px-5 text-sm font-semibold text-ink-700 shadow-sm transition hover:bg-ink-50 active:scale-[0.97]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? t.copied : t.copyLink}
            </button>
          </div>

          {/* CTA card */}
          <div className="mt-10 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 to-white p-6">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
              <ArrowUpLeft className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-black text-ink-950">{t.ctaTitle}</h3>
            <p className="mt-2 text-sm leading-7 text-ink-600">{t.ctaDesc}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/intake"
                className="inline-flex h-11 items-center rounded-xl bg-brand-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.97]"
              >
                {t.ctaAnalyze}
              </Link>
              <Link
                href="/lawyers"
                className="inline-flex h-11 items-center rounded-xl border border-brand-200 bg-white px-5 text-sm font-bold text-brand-700 transition hover:bg-brand-50 active:scale-[0.97]"
              >
                {t.ctaLawyer}
              </Link>
            </div>
          </div>

          {/* Disclaimer */}
          <p className="mt-10 border-t border-ink-100 pt-6 text-xs leading-7 text-ink-400">
            {t.disclaimer}
          </p>
        </div>
      </div>
    </>
  );
}
