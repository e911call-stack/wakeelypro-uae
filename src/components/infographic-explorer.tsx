"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpLeft,
  BookOpen,
  Filter,
  Search,
  Sparkles,
  Tags,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { InfographicCard } from "@/components/infographic-card";
import {
  INFOGRAPHIC_CATEGORIES,
  INFOGRAPHICS,
  TOPICS,
  getTopInfographics,
  topicKeysOf,
  type InfographicCategory,
  type InfographicItem,
} from "@/lib/infographics";
import { useLocale } from "@/lib/locale-provider";
import { cn } from "@/lib/utils";

type Props = {
  initialSlug?: string;
};

// Redirect old ?infographic=<slug> deep links to /easy-law/<slug>
function useRedirectOldDeepLink(initialSlug?: string) {
  const router = useRouter();
  const redirected = useRef(false);
  useEffect(() => {
    if (initialSlug && !redirected.current) {
      redirected.current = true;
      router.replace(`/easy-law/${initialSlug}`);
    }
  }, [initialSlug, router]);
}

const LABELS = {
  ar: {
    heroBadge: "Easy Law · شرح بصري للقانون الإماراتي",
    heroTitle: "افهم القانون بصورة أوضح.",
    heroSub:
      "ملخصات بصرية قصيرة تساعدك على فهم الفكرة الأساسية، واكتشاف الخطوة التالية قبل طلب استشارة متخصصة.",
    chipReady: (n: number) => `${n} إنفوغرافيك جاهز`,
    chipSearch: "بحث حسب الموضوع",
    chipArabic: "محتوى عربي أولاً",
    stampBrand: "WakeelyPro",
    stampText: "من المعلومة إلى القرار",
    libraryLabel: "مكتبة الشروحات",
    libraryTitle: "ابحث عن موضوعك",
    modeAll: "كل الشروحات",
    modeTop: "مختارات محررة",
    searchPlaceholder: "ابحث عن رهن، شيك، عقد، ملكية...",
    searchLabel: "ابحث في العناوين والموضوعات",
    categoryAll: "الكل",
    topicLabel: "الموضوعات:",
    topicAll: "كل الموضوعات",
    results: (n: number) => `${n} نتيجة`,
    featuredTitle: "شروحات مختارة بعناية",
    orderTopic: "مرتبة حسب الموضوع",
    orderViews: "مرتبة حسب الاختيار",
    noResults: "لم نجد شرحاً مطابقاً",
    noResultsHint: "جرّب كلمة مختلفة أو أزل بعض الفلاتر.",
    clearFilters: "مسح الفلاتر",
    topViewed: "الأكثر تصفحاً",
    topViewedDesc: "شروحات مختارة لتبدأ منها.",
    startHere: "ابدأ من هنا",
    seeAll: (n: number) => `عرض كل الشروحات (${n})`,
    ctaTitle: "تحتاج تطبيقاً على حالتك؟",
    ctaDesc: "حوّل ما قرأته إلى خطوات عملية عبر الاستشارة الذكية أو اطلب محامياً متخصصاً.",
    ctaAnalyze: "حلّل حالتك",
    ctaLawyer: "ابحث عن محامٍ",
    enlarge: "اضغط للتكبير",
  },
  en: {
    heroBadge: "Easy Law · Visual guides to UAE law",
    heroTitle: "Understand the law, visually.",
    heroSub:
      "Short visual summaries that explain the core idea and the next step — before you seek expert advice.",
    chipReady: (n: number) => `${n} infographics ready`,
    chipSearch: "Search by topic",
    chipArabic: "Arabic-first content",
    stampBrand: "WakeelyPro",
    stampText: "From insight to decision",
    libraryLabel: "Easy Law Library",
    libraryTitle: "Find your topic",
    modeAll: "All infographics",
    modeTop: "Editor's picks",
    searchPlaceholder: "Search mortgage, check, contract, ownership...",
    searchLabel: "Search titles, topics and keywords",
    categoryAll: "All",
    topicLabel: "Topics:",
    topicAll: "All topics",
    results: (n: number) => `${n} result${n === 1 ? "" : "s"}`,
    featuredTitle: "Hand-picked infographics",
    orderTopic: "Sorted by topic",
    orderViews: "Sorted by picks",
    noResults: "No matching infographic found",
    noResultsHint: "Try a different keyword or remove some filters.",
    clearFilters: "Clear filters",
    topViewed: "Editor's picks",
    topViewedDesc: "A good place to start.",
    startHere: "Start here",
    seeAll: (n: number) => `See all ${n} guides`,
    ctaTitle: "Need this applied to your case?",
    ctaDesc: "Turn what you just read into practical steps with smart consultation or a specialist lawyer.",
    ctaAnalyze: "Analyze your case",
    ctaLawyer: "Find a lawyer",
    enlarge: "Click to enlarge",
  },
} as const;

function normalizeAr(s: string): string {
  return s
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase();
}

function haystackOf(item: InfographicItem): string {
  return normalizeAr(
    [
      item.title.ar,
      item.title.en,
      item.description.ar,
      item.description.en,
      item.categoryLabel.ar,
      item.categoryLabel.en,
      ...item.topics.flatMap((topic) => [topic.ar, topic.en]),
      ...item.tags,
    ].join(" "),
  );
}

export function InfographicExplorer({ initialSlug }: Props) {
  const { locale } = useLocale();
  const t = LABELS[locale];

  const router = useRouter();
  useRedirectOldDeepLink(initialSlug);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<InfographicCategory | "all">("all");
  const [topics, setTopics] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<"all" | "top">("all");
  const [mounted, setMounted] = useState(false);

  // Skeletons during hydration so the first paint never flashes an empty grid.
  useEffect(() => {
    setMounted(true);
  }, []);

  const keysBySlug = useMemo(
    () => new Map(INFOGRAPHICS.map((item) => [item.slug, topicKeysOf(item)])),
    [],
  );

  const filtered = useMemo(() => {
    const normalized = normalizeAr(query.trim());
    const topicList = Array.from(topics);
    let results = INFOGRAPHICS.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (topicList.length > 0) {
        const keys = keysBySlug.get(item.slug) ?? [];
        if (!topicList.some((key) => keys.includes(key))) return false;
      }
      if (normalized && !haystackOf(item).includes(normalized)) return false;
      return true;
    });
    if (mode === "top") results = [...results].sort((a, b) => b.popularity - a.popularity);
    return results;
  }, [category, keysBySlug, mode, query, topics]);

  const topItems = useMemo(() => getTopInfographics(5), []);
  const hasFilters = Boolean(query.trim() || category !== "all" || topics.size > 0);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const scrollToGrid = () => {
    gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openViewer = (item: InfographicItem) => {
    router.push(`/easy-law/${item.slug}`);
  };

  const toggleTopic = (key: string) => {
    setTopics((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const clearFilters = () => {
    setQuery("");
    setCategory("all");
    setTopics(new Set());
  };

  return (
    <>
      {/* ---- Hero ---- */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-[2rem] border border-brand-100 bg-gradient-to-br from-ink-950 via-slate-900 to-brand-950 px-4 py-6 text-white shadow-xl sm:px-8 lg:px-12 lg:py-12">
        <div className="pointer-events-none absolute -start-20 -top-24 h-64 w-64 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -end-16 h-72 w-72 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="relative grid gap-6 lg:grid-cols-[1.2fr_.8fr] lg:items-center lg:gap-8">
          <div>
            <Badge tone="info" icon={<Sparkles className="h-3.5 w-3.5" />}>
              {t.heroBadge}
            </Badge>
            <h1 className="mt-3 text-2xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              <span className="block">Easy Law</span>
              <span className="mt-1 block text-brand-300 sm:mt-2">{t.heroTitle}</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base sm:leading-8">{t.heroSub}</p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-slate-200 sm:mt-6 sm:gap-3">
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{t.chipReady(INFOGRAPHICS.length)}</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{t.chipSearch}</span>
              <span className="rounded-full border border-white/15 bg-white/10 px-3 py-2">{t.chipArabic}</span>
            </div>
          </div>
          <div className="relative mx-auto hidden w-full max-w-xs lg:block">
            <div className="rotate-[-5deg] rounded-[1.5rem] border border-white/20 bg-white/10 p-3 shadow-2xl backdrop-blur-sm">
              <Image
                src="/infographics/uae-lease-registration.svg"
                alt={locale === "ar" ? "إنفوغرافيك قانوني" : "Legal infographic"}
                width={360}
                height={640}
                className="h-[280px] w-full rounded-xl object-cover object-top"
                priority
              />
            </div>
            <div className="absolute -bottom-5 -start-8 rounded-2xl border border-white/15 bg-ink-900/90 px-4 py-3 shadow-xl backdrop-blur">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-brand-300">{t.stampBrand}</div>
              <div className="mt-1 text-sm font-bold">{t.stampText}</div>
            </div>
          </div>
        </div>
      </section>

      {/* ---- Main column + sidebar ---- */}
      <section className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {/* Filter card */}
          <Card className="border-ink-200/80 shadow-sm">
            <CardBody>
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                    <BookOpen className="h-4 w-4" /> {t.libraryLabel}
                  </div>
                  <h2 className="mt-2 text-2xl font-black text-ink-950">{t.libraryTitle}</h2>
                </div>
                <div className="inline-flex rounded-xl border border-ink-200 bg-ink-50 p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setMode("all")}
                    className={cn(
                      "rounded-lg px-3 py-2 transition",
                      mode === "all" ? "bg-white text-brand-700 shadow-sm" : "text-ink-500",
                    )}
                  >
                    {t.modeAll}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("top")}
                    className={cn(
                      "rounded-lg px-3 py-2 transition",
                      mode === "top" ? "bg-white text-brand-700 shadow-sm" : "text-ink-500",
                    )}
                  >
                    {t.modeTop}
                  </button>
                </div>
              </div>

              <div className="relative mt-5">
                <Search className="pointer-events-none absolute end-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t.searchPlaceholder}
                  aria-label={t.searchLabel}
                  className="w-full rounded-2xl border border-ink-200 bg-white py-3.5 pe-12 ps-4 text-sm text-ink-900 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="absolute end-10 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-ink-100 text-ink-500 transition hover:bg-ink-200 hover:text-ink-900"
                    aria-label={t.clearFilters}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategory("all")}
                  className={cn(
                    "rounded-full border px-3 py-2 text-xs font-bold transition",
                    category === "all"
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-ink-200 text-ink-600 hover:border-brand-300 hover:text-brand-700",
                  )}
                >
                  {t.categoryAll}
                </button>
                {INFOGRAPHIC_CATEGORIES.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCategory(item.key)}
                    className={cn(
                      "rounded-full border px-3 py-2 text-xs font-bold transition",
                      category === item.key
                        ? "border-brand-600 bg-brand-600 text-white"
                        : "border-ink-200 text-ink-600 hover:border-brand-300 hover:text-brand-700",
                    )}
                  >
                    {item.label[locale]}
                  </button>
                ))}
              </div>

              {/* Topic chips (multi-select) */}
              <div className="mt-4">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink-500">
                  <Tags className="h-3.5 w-3.5" /> {t.topicLabel}
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <button
                    type="button"
                    onClick={() => setTopics(new Set())}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                      topics.size === 0
                        ? "border-brand-600 bg-brand-600 text-white"
                        : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50",
                    )}
                  >
                    {t.topicAll}
                  </button>
                  {TOPICS.map((topic) => {
                    const active = topics.has(topic.key);
                    return (
                      <button
                        key={topic.key}
                        type="button"
                        onClick={() => toggleTopic(topic.key)}
                        aria-pressed={active}
                        className={cn(
                          "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          active
                            ? "border-accent-600 bg-accent-50 text-accent-800"
                            : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50",
                        )}
                      >
                        {topic.label[locale]}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardBody>
          </Card>

          {/* Result header */}
          <div ref={gridRef} className="mt-6 flex flex-wrap items-center justify-between gap-3 scroll-mt-24">
            <div>
              <div className="text-xs font-semibold text-ink-500">{t.results(filtered.length)}</div>
              <h2 className="mt-1 text-xl font-black text-ink-950">{t.featuredTitle}</h2>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden items-center gap-1.5 text-xs text-ink-500 sm:flex">
                <Filter className="h-3.5 w-3.5" />
                {mode === "top" ? t.orderViews : t.orderTopic}
              </div>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-600 transition hover:bg-ink-50 hover:text-ink-900"
                >
                  <X className="h-3.5 w-3.5" />
                  {t.clearFilters}
                </button>
              )}
            </div>
          </div>

          {/* Grid */}
          {!mounted ? (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {Array.from({ length: 6 }).map((_, index) => (
                <div key={index} className="overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-sm">
                  <Skeleton className="aspect-[9/16] w-full rounded-none" />
                  <div className="space-y-2 p-3">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-ink-300 bg-white px-6 py-16 text-center">
              <Search className="mx-auto h-8 w-8 text-ink-300" />
              <h3 className="mt-3 font-bold text-ink-900">{t.noResults}</h3>
              <p className="mt-1 text-sm text-ink-500">{t.noResultsHint}</p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition hover:bg-ink-50"
                >
                  <X className="h-4 w-4" />
                  {t.clearFilters}
                </button>
              )}
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {filtered.map((item, index) => (
                <InfographicCard
                  key={item.slug}
                  item={item}
                  locale={locale}
                  rank={mode === "top" ? index + 1 : undefined}
                  onOpen={openViewer}
                />
              ))}
            </div>
          )}
        </div>

        {/* Sidebar */}
        <aside className="min-w-0 space-y-5">
          <Card className="overflow-hidden border-ink-200/80">
            <div className="bg-gradient-to-br from-brand-700 to-ink-900 px-5 py-5 text-white">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-brand-200">
                <Sparkles className="h-4 w-4" /> {t.topViewed}
              </div>
              <h2 className="mt-2 text-xl font-black">{t.startHere}</h2>
              <p className="mt-1 text-xs leading-6 text-slate-300">{t.topViewedDesc}</p>
            </div>
            <CardBody className="space-y-1 p-3">
              {topItems.map((item, index) => (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => openViewer(item)}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-start transition hover:bg-brand-50"
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink-100 text-xs font-black text-brand-700">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-ink-800">{item.title[locale]}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-ink-500">
                      {item.categoryLabel[locale]}
                    </span>
                  </span>
                </button>
              ))}
              {/*
                These 5 are a curated starting point, not the whole
                library — make that explicit so the panel doesn't read as
                "this is all there is" when there are actually
                INFOGRAPHICS.length guides available.
              */}
              <button
                type="button"
                onClick={scrollToGrid}
                className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-200 px-2 py-2.5 text-xs font-bold text-brand-700 transition hover:bg-brand-50"
              >
                {t.seeAll(INFOGRAPHICS.length)}
              </button>
            </CardBody>
          </Card>

          <div className="rounded-2xl border border-brand-100 bg-brand-50 p-5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 text-white">
              <ArrowUpLeft className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-black text-ink-950">{t.ctaTitle}</h3>
            <p className="mt-2 text-sm leading-7 text-ink-600">{t.ctaDesc}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="/intake"
                className="rounded-lg bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700"
              >
                {t.ctaAnalyze}
              </a>
              <a
                href="/lawyers"
                className="rounded-lg border border-brand-200 bg-white px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
              >
                {t.ctaLawyer}
              </a>
            </div>
          </div>
        </aside>
      </section>

    </>
  );
}
