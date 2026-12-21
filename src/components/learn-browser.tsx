"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { matchesText } from "@/lib/library-search";
import {
  Home,
  Briefcase,
  Car,
  ShoppingBag,
  Users,
  Search,
  X,
  Clock,
  ArrowRight,
  Scale,
  Layers,
  Check,
} from "lucide-react";
import type { LearnCategory, LawReference } from "@/lib/learn-data";

/** Slimmed-down article shape sent to the client (no heavy `content` blocks). */
export type LearnBrowserArticle = {
  slug: string;
  category: LearnCategory;
  title: { ar: string; en: string };
  excerpt: { ar: string; en: string };
  readTime: number;
  publishedAt: string;
  lawReferences: LawReference[];
  tags: string[];
  keyQuestions: string[];
};

export type LearnBrowserCategory = {
  key: LearnCategory;
  ar: string;
  en: string;
  description: { ar: string; en: string };
  color: string;
};

const ICONS: Record<LearnCategory, typeof Home> = {
  rental: Home,
  labor: Briefcase,
  traffic: Car,
  consumer: ShoppingBag,
  family: Users,
};

const fmtDate = (iso: string, locale: string) =>
  new Date(iso).toLocaleDateString(locale === "ar" ? "ar" : "en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

export function LearnBrowser({
  locale,
  articles,
  categories,
  initialCats,
  initialQuery,
}: {
  locale: "ar" | "en";
  articles: LearnBrowserArticle[];
  categories: LearnBrowserCategory[];
  initialCats: string[];
  initialQuery: string;
}) {
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const label = (c: { ar: string; en: string }) => (locale === "ar" ? c.ar : c.en);

  const [cats, setCats] = useState<string[]>(initialCats);
  const [query, setQuery] = useState<string>(initialQuery);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Keep the URL shareable/deep-linkable without a server round-trip.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const next = new URLSearchParams();
    cats.forEach((c) => next.append("cat", c));
    if (query.trim()) next.set("q", query.trim());
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `/library?tab=articles&${qs}` : "/library?tab=articles");
  }, [cats, query]);

  const q = query.toLowerCase().trim();

  const filtered = useMemo(() => {
    let list = articles;
    if (cats.length) list = list.filter((a) => cats.includes(a.category));
    if (q) {
      list = list.filter((a) => {
        const blob = [
          a.title.ar,
          a.title.en,
          a.excerpt.ar,
          a.excerpt.en,
          a.tags.join(" "),
          a.lawReferences.map((l) => `${l.name} ${l.number}/${l.year}`).join(" "),
          a.keyQuestions.join(" "),
        ]
          .join(" ")
          .toLowerCase();
        return matchesText(blob, q);
      });
    }
    return list;
  }, [articles, cats, q]);

  const hasFilter = cats.length > 0 || q.length > 0;
  const activeCategories = categories.filter((c) => cats.includes(c.key));
  const countFor = (key: string) => articles.filter((a) => a.category === key).length;

  const scrollToResults = () => {
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleCat = (key: string) => {
    setCats((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
    requestAnimationFrame(scrollToResults);
  };

  const resetCats = () => {
    setCats([]);
    requestAnimationFrame(scrollToResults);
  };

  const clearAll = () => {
    setCats([]);
    setQuery("");
    requestAnimationFrame(scrollToResults);
  };

  const featured = articles.slice(0, 3);

  return (
    <div>
      {/* ---- Search ---- */}
      <div className="mx-auto max-w-2xl">
        <div className="relative">
          <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              "ابحث في المقالات، الوسوم، أو أسماء القوانين...",
              "Search articles, tags, or law names...",
            )}
            className="w-full rounded-xl border border-ink-200 bg-white px-4 py-3 pe-10 text-sm text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            aria-label={t("ابحث في المقالات", "Search articles")}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("مسح البحث", "Clear search")}
              className="absolute end-8 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-ink-400 hover:bg-ink-100 hover:text-ink-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ---- Browse by category (hero cards) ---- */}
      <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <CategoryCard
          active={cats.length === 0}
          dimmed={hasFilter}
          gradient="from-ink-700 to-ink-900"
          icon={Layers}
          title={t("كل المواضيع", "All topics")}
          subtitle={t("تصفح كل المقالات", "Browse every article")}
          count={articles.length}
          countLabel={t("مقال", "articles")}
          onClick={resetCats}
        />
        {categories.map((c) => {
          const active = cats.includes(c.key);
          return (
            <CategoryCard
              key={c.key}
              active={active}
              dimmed={hasFilter && !active}
              gradient={c.color}
              icon={ICONS[c.key]}
              title={label(c)}
              subtitle={locale === "ar" ? c.en : c.ar}
              count={countFor(c.key)}
              countLabel={t("مقال", "articles")}
              onClick={() => toggleCat(c.key)}
            />
          );
        })}
      </div>

      {/* ---- Sticky filter summary: always shows what's active + live count ---- */}
      <div className="sticky top-0 z-30 -mx-4 mt-4 border-y border-ink-100 bg-white/90 px-4 py-2 backdrop-blur lg:top-16 lg:mx-0 lg:rounded-xl lg:border lg:bg-white/95">
        <div className="flex items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink-900 px-2.5 py-1 text-xs font-bold text-white">
            {filtered.length}
            <span className="font-normal opacity-80">{t("من المقالات", "of")}</span>
            {articles.length}
          </span>

          <div className="-mx-1 flex flex-1 items-center gap-1.5 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <FilterChip active={cats.length === 0} onClick={resetCats}>
              {t("الكل", "All")}
            </FilterChip>
            {categories.map((c) => (
              <FilterChip key={c.key} active={cats.includes(c.key)} onClick={() => toggleCat(c.key)}>
                {label(c)}
              </FilterChip>
            ))}
          </div>

          {hasFilter && (
            <button
              type="button"
              onClick={clearAll}
              className="shrink-0 rounded-full border border-ink-200 px-2.5 py-1 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
            >
              {t("مسح", "Clear")}
            </button>
          )}
        </div>
      </div>

      {/* ---- Active-filter context line ---- */}
      {hasFilter && (
        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-600">
          <span>{t("تعرض النتائج لـ:", "Showing results for:")}</span>
          {activeCategories.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => toggleCat(c.key)}
              className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100 transition-colors hover:bg-brand-100"
            >
              {label(c)}
              <X className="h-3 w-3" />
            </button>
          ))}
          {q && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="inline-flex items-center gap-1 rounded-full bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700 transition-colors hover:bg-ink-200"
            >
              «{query}»
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* ---- Results ---- */}
      <div ref={resultsRef} id="results" className="scroll-mt-24 mt-6">
        <div className="mb-4 flex items-end justify-between gap-2">
          <h2 className="text-xl font-extrabold text-ink-900 sm:text-2xl">
            {hasFilter
              ? `${filtered.length} ${t("نتيجة", "results")}`
              : t("جميع المقالات", "All articles")}
          </h2>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-300 bg-white py-16 text-center">
            <p className="text-base font-semibold text-ink-800">
              {t("لا توجد مقالات تطابق بحثك.", "No articles match your search.")}
            </p>
            <p className="mt-1 text-sm text-ink-500">
              {t("جرّب كلمات بحث أخرى أو أزل بعض الفلاتر.", "Try different keywords or remove some filters.")}
            </p>
            <button
              type="button"
              onClick={clearAll}
              className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              {t("عرض جميع المقالات", "View all articles")}
            </button>
          </div>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((a) => {
              const c = categories.find((x) => x.key === a.category);
              const Icon = ICONS[a.category];
              return (
                <li key={a.slug}>
                  <Link href={`/learn/${a.slug}`} className="group block h-full">
                    <Card className="h-full transition-shadow group-hover:shadow-md">
                      <CardBody className="flex h-full flex-col space-y-3">
                        <div className="flex items-center gap-2">
                          {c && (
                            <Badge tone="info" icon={<Icon className="h-3 w-3" />}>
                              {label(c)}
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-ink-900 group-hover:text-brand-700">
                          {locale === "ar" ? a.title.ar : a.title.en}
                        </h3>
                        <p className="line-clamp-3 text-sm leading-7 text-ink-600">
                          {locale === "ar" ? a.excerpt.ar : a.excerpt.en}
                        </p>
                        {a.lawReferences.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-500">
                            <Scale className="h-3 w-3" />
                            {a.lawReferences.slice(0, 2).map((l, i) => (
                              <span key={i} className="rounded-md bg-ink-100 px-1.5 py-0.5">
                                {l.name} {l.number}/{l.year}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="mt-auto flex items-center justify-between border-t border-ink-100 pt-3 text-xs text-ink-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {a.readTime} {t("د قراءة", "min read")}
                          </span>
                          <span>{fmtDate(a.publishedAt, locale)}</span>
                        </div>
                      </CardBody>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* ---- Featured (only on the default, unfiltered view) ---- */}
      {!hasFilter && (
        <div className="mt-12">
          <div className="mb-4 flex items-end justify-between gap-2">
            <h2 className="text-2xl font-extrabold text-ink-900">
              {t("مقالات مختارة", "Featured articles")}
            </h2>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {featured.map((a) => {
              const c = categories.find((x) => x.key === a.category);
              return (
                <Link key={a.slug} href={`/learn/${a.slug}`} className="group">
                  <Card className="h-full transition-shadow group-hover:shadow-md">
                    <CardBody className="flex h-full flex-col">
                      {c && (
                        <Badge tone="info" className="self-start">
                          {label(c)}
                        </Badge>
                      )}
                      <h3 className="mt-3 text-base font-bold text-ink-900 group-hover:text-brand-700">
                        {locale === "ar" ? a.title.ar : a.title.en}
                      </h3>
                      <p className="mt-2 line-clamp-3 text-sm leading-7 text-ink-600">
                        {locale === "ar" ? a.excerpt.ar : a.excerpt.en}
                      </p>
                      <div className="mt-auto flex items-center justify-between pt-3 text-xs text-ink-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {a.readTime} {t("د قراءة", "min read")}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1 rtl:rotate-180" />
                      </div>
                    </CardBody>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function CategoryCard({
  active,
  dimmed,
  gradient,
  icon: Icon,
  title,
  subtitle,
  count,
  countLabel,
  onClick,
}: {
  active: boolean;
  dimmed: boolean;
  gradient: string;
  icon: typeof Home;
  title: string;
  subtitle: string;
  count: number;
  countLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative w-[150px] shrink-0 snap-start overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-start text-white shadow-sm transition-all sm:w-auto",
        gradient,
        active
          ? "ring-2 ring-ink-900 ring-offset-2"
          : dimmed
            ? "opacity-60 hover:opacity-100 hover:-translate-y-0.5"
            : "hover:-translate-y-0.5",
      )}
    >
      <Icon className="h-7 w-7 opacity-90" />
      <h3 className="mt-3 text-base font-bold">{title}</h3>
      <p className="text-xs opacity-85">{subtitle}</p>
      <div className="mt-3 text-[10px] font-semibold opacity-75">
        {count} {countLabel}
      </div>
      {active && (
        <span className="absolute end-3 top-3 grid h-6 w-6 place-items-center rounded-full bg-white text-emerald-600 shadow">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
        active
          ? "border-brand-500 bg-brand-500 text-white shadow-sm"
          : "border-ink-200 bg-white text-ink-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700",
      )}
    >
      {children}
    </button>
  );
}
