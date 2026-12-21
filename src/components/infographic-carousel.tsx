"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getFeaturedInfographics, INFOGRAPHICS } from "@/lib/infographics";
import { useLocale } from "@/lib/locale-provider";

const LABELS = {
  ar: {
    badge: "Easy Law",
    title: "فهم القوانين بسهولة",
    subtitle: "شروحات بصرية مبسطة لحقوقك والتزاماتك في القانون الإماراتي.",
    cta: "تصفح كل الشروحات",
    prev: "السابق",
    next: "التالي",
    open: "عرض الشرح",
  },
  en: {
    badge: "Easy Law",
    title: "Understand the Law Visually",
    subtitle: "Simple visual explanations of your rights and duties under UAE law.",
    cta: "Browse all explanations",
    prev: "Previous",
    next: "Next",
    open: "Open infographic",
  },
} as const;

const ITEMS = getFeaturedInfographics(9);

export function InfographicCarousel() {
  const { locale, dir } = useLocale();
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement>(null);
  const t = LABELS[locale];

  const scrollByPage = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const amount = track.clientWidth * (dir === "rtl" ? -direction : direction);
    track.scrollBy({ left: amount, behavior: "smooth" });
  };

  const open = (slug: string) => {
    router.push(`/library?tab=understand&infographic=${slug}`);
  };

  return (
    <section className="border-y border-ink-100 bg-ink-50/60 py-14 sm:py-20 overflow-hidden">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <Badge tone="info" icon={<Sparkles className="h-3.5 w-3.5" />}>
              {t.badge}
            </Badge>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl">
              {t.title}
            </h2>
            <p className="mt-2 text-sm leading-7 text-ink-600 sm:text-base">{t.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              className="grid h-10 w-10 place-items-center rounded-full border border-ink-200 bg-white text-ink-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700"
              aria-label={t.prev}
            >
              {dir === "rtl" ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              className="grid h-10 w-10 place-items-center rounded-full border border-ink-200 bg-white text-ink-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700"
              aria-label={t.next}
            >
              {dir === "rtl" ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          className="mt-8 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden scroll-smooth"
        >
          {ITEMS.map((item) => (
            <button
              key={item.slug}
              type="button"
              onClick={() => open(item.slug)}
              className="group relative w-[75%] shrink-0 snap-start overflow-hidden rounded-2xl border border-ink-200/80 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-brand-300 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:w-[calc((100%-1.5rem)/2)] md:w-[calc((100%-3rem)/4)]"
              aria-label={`${t.open}: ${item.title[locale]}`}
            >
              <div className="relative aspect-[9/16] bg-ink-50">
                <Image
                  src={item.image}
                  alt={item.title[locale]}
                  fill
                  sizes="(max-width: 640px) 75vw, (max-width: 767px) 50vw, 25vw"
                  className="object-contain p-3 transition duration-500 group-hover:scale-[1.02]"
                  loading="lazy"
                />
                <div className="absolute inset-x-0 bottom-0 p-3 pt-8">
                  <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-ink-600 shadow-sm">
                    {item.categoryLabel[locale]}
                  </span>
                  <h3 className="mt-1.5 line-clamp-2 text-sm font-bold leading-6 text-ink-900">
                    {item.title[locale]}
                  </h3>
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-ink-600">
            <strong className="font-bold text-ink-900">{INFOGRAPHICS.length}</strong>{" "}
            {locale === "ar" ? "إنفوغرافيك جاهز للاستكشاف" : "infographics ready to explore"}
          </p>
          <button
            type="button"
            onClick={() => router.push("/library?tab=understand")}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700"
          >
            {t.cta}
            {dir === "rtl" ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </section>
  );
}
