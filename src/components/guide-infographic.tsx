"use client";

import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import {
  X,
  ZoomIn,
  ZoomOut,
  Download,
  Share2,
  Copy,
  Check,
  Loader2,
  Maximize2,
  ChevronUp,
  Image as ImageIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { shareInfographicImage, copyToClipboard } from "@/lib/infographic-share";

// Labels
const L = {
  ar: {
    viewInfographic: "عرض الإنفوجرافيك",
    close: "إغلاق",
    shareImage: "شارك الصورة",
    sharing: "جارٍ التحضير...",
    downloaded: "تم التحميل",
    copyLink: "نسخ الرابط",
    copied: "تم النسخ",
    scrollUp: "العودة للنص",
    expand: "تكبير",
    collapse: "تصغير",
  },
  en: {
    viewInfographic: "View Infographic",
    close: "Close",
    shareImage: "Share Image",
    sharing: "Preparing...",
    downloaded: "Downloaded",
    copyLink: "Copy Link",
    copied: "Copied",
    scrollUp: "Back to text",
    expand: "Expand",
    collapse: "Collapse",
  },
};

type Props = {
  src: string;
  alt: string;
  slug: string;
  locale: "ar" | "en";
};

type ShareStatus = "idle" | "sharing" | "downloaded";

export function GuideInfographic({ src, alt, slug, locale }: Props) {
  const t = L[locale];
  const [isOpen, setIsOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [shareStatus, setShareStatus] = useState<ShareStatus>("idle");
  const [copied, setCopied] = useState(false);
  const [showFab, setShowFab] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);

  // Intersection observer to show/hide floating FAB
  useEffect(() => {
    const el = anchorRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setShowFab(!entry.isIntersecting),
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset zoom when closing lightbox
  useEffect(() => {
    if (!isOpen) setZoom(1);
  }, [isOpen]);

  // Lock body scroll when lightbox is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [isOpen]);

  const pageUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/guides/${slug}`
      : `/guides/${slug}`;

  const handleShare = async () => {
    setShareStatus("sharing");
    const result = await shareInfographicImage({
      imageUrl: src,
      fileName: `${slug}.webp`,
      title: alt,
      text: alt,
      linkUrl: pageUrl,
    });
    if (result === "downloaded") {
      setShareStatus("downloaded");
      window.setTimeout(() => setShareStatus("idle"), 1800);
    } else {
      setShareStatus("idle");
    }
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(pageUrl);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const zoomIn = () => setZoom((z) => Math.min(z + 0.5, 3));
  const zoomOut = () => setZoom((z) => Math.max(z - 0.5, 1));

  return (
    <>
      {/* Inline Preview Card */}
      <div ref={anchorRef} className="my-8">
        <div className="group relative overflow-hidden rounded-2xl border border-ink-200 bg-gradient-to-b from-ink-50 to-white shadow-sm">
          {/* Header bar */}
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-brand-600" />
              <span className="text-sm font-bold text-ink-800">
                {locale === "ar" ? "ملخص بصري" : "Visual Summary"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 shadow-sm transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 active:scale-[0.97]"
            >
              <Maximize2 className="h-3 w-3" />
              {t.expand}
            </button>
          </div>

          {/* Image preview */}
          <div
            className="relative cursor-pointer"
            onClick={() => setIsOpen(true)}
          >
            {/* Desktop: cropped preview window */}
            <div className="mx-auto hidden max-w-md overflow-hidden sm:block">
              <div className="relative aspect-[9/14] w-full">
                <Image
                  src={src}
                  alt={alt}
                  fill
                  sizes="448px"
                  className="object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white to-transparent" />
              </div>
            </div>

            {/* Mobile: taller preview, full bleed */}
            <div className="block overflow-hidden sm:hidden">
              <div className="relative w-full" style={{ aspectRatio: "9/12" }}>
                <Image
                  src={src}
                  alt={alt}
                  fill
                  sizes="100vw"
                  className="object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-white to-transparent" />
              </div>
            </div>

            {/* Hover overlay */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/10">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-brand-700 opacity-0 shadow-lg backdrop-blur-sm transition-opacity group-hover:opacity-100">
                <ZoomIn className="h-5 w-5" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating FAB when inline card is scrolled away */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            anchorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          className={cn(
            "fixed bottom-24 left-1/2 z-30 -translate-x-1/2 transition-all duration-300 md:bottom-8",
            showFab
              ? "translate-y-0 opacity-100"
              : "translate-y-4 pointer-events-none opacity-0",
          )}
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.97]">
            <ImageIcon className="h-3.5 w-3.5" />
            {t.viewInfographic}
          </span>
        </button>
      )}

      {/* Lightbox Overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/60 backdrop-blur-sm">
          {/* Top bar */}
          <div className="flex items-center justify-between border-b border-white/10 bg-black/40 px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-white/70" />
              <span className="text-sm font-semibold text-white">
                {locale === "ar" ? "الملخص البصري" : "Visual Summary"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {/* Zoom controls */}
              <button
                type="button"
                onClick={zoomOut}
                disabled={zoom <= 1}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 transition hover:bg-white/10 disabled:opacity-30"
                title={t.collapse}
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="min-w-[3rem] text-center text-xs font-mono text-white/60">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={zoomIn}
                disabled={zoom >= 3}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 transition hover:bg-white/10 disabled:opacity-30"
                title={t.expand}
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              <div className="mx-1 h-5 w-px bg-white/20" />

              {/* Share */}
              <button
                type="button"
                onClick={handleShare}
                disabled={shareStatus === "sharing"}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-white/10 disabled:opacity-50"
              >
                {shareStatus === "sharing" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : shareStatus === "downloaded" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {shareStatus === "sharing"
                    ? t.sharing
                    : shareStatus === "downloaded"
                      ? t.downloaded
                      : t.shareImage}
                </span>
              </button>

              {/* Copy link */}
              <button
                type="button"
                onClick={handleCopy}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 transition hover:bg-white/10"
                title={t.copyLink}
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Download */}
              <a
                href={src}
                download={`${slug}.webp`}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 transition hover:bg-white/10"
                title={t.downloaded}
              >
                <Download className="h-3.5 w-3.5" />
              </a>

              <div className="mx-1 h-5 w-px bg-white/20" />

              {/* Close */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-lg text-white/80 transition hover:bg-white/10"
                title={t.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable image area */}
          <div className="flex-1 overflow-auto">
            <div className="flex min-h-full items-start justify-center py-4">
              <div
                className="relative origin-top transition-transform duration-200"
                style={{ transform: `scale(${zoom})` }}
              >
                {/* Desktop: 400px wide */}
                <div className="hidden sm:block">
                  <div className="relative" style={{ width: "400px", aspectRatio: "9/16" }}>
                    <Image
                      src={src}
                      alt={alt}
                      fill
                      sizes="400px"
                      className="object-contain"
                      priority
                    />
                  </div>
                </div>

                {/* Mobile: 85vw, slightly shorter ratio */}
                <div className="block sm:hidden">
                  <div className="relative w-[85vw]" style={{ aspectRatio: "9/14" }}>
                    <Image
                      src={src}
                      alt={alt}
                      fill
                      sizes="85vw"
                      className="object-contain"
                      priority
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="border-t border-white/10 bg-black/40 px-4 py-3 backdrop-blur-md">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setTimeout(() => {
                  window.scrollTo({
                    top: document.documentElement.scrollHeight,
                    behavior: "smooth",
                  });
                }, 100);
              }}
              className="mx-auto flex items-center gap-2 rounded-full bg-white/10 px-5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              {t.scrollUp}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
