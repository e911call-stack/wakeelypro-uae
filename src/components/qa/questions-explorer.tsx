"use client";

import Link from "next/link";
import {ArrowLeft, ArrowRight, MessageSquare, Search, X} from "lucide-react";
import {useEffect, useMemo, useRef, useState, type ReactNode} from "react";
import {cn, formatRelativeTime} from "@/lib/utils";
import {TOPIC_LIST, topicByKey, topicForArea, type TopicKey} from "@/lib/topics";

export interface QuestionListItem {
  id: string;
  slug: string;
  title: string;
  originalQuestion: string | null;
  status: string;
  urgency: string | null;
  country: string | null;
  city: string | null;
  answerCount: number;
  viewCount: number;
  helpfulCount: number;
  createdAt: string;
  practiceArea: { id: string; slug: string; nameAr: string; nameEn: string } | null;
  jurisdiction: { code: string; nameAr: string; nameEn: string } | null;
  user: { name: string } | null;
  aiSummary: string | null;
}

interface ExplorerProps {
  initialQuestions: QuestionListItem[];
  initialTotal: number;
  initialQ: string;
  initialTopic: TopicKey | null;
  initialPage: number;
}

const PAGE_SIZE = 12;

const SUGGESTIONS = ["إخلاء مستأجر", "رواتب متأخرة", "حضانة الأطفال", "ميراث", "تعويض حادث"];

const TILE_TONES = [
  "bg-brand-50 text-brand-700 ring-brand-200",
  "bg-accent-50 text-accent-700 ring-accent-200",
  "bg-amber-50 text-amber-700 ring-amber-200",
  "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "bg-indigo-50 text-indigo-700 ring-indigo-200",
  "bg-rose-50 text-rose-700 ring-rose-200",
  "bg-sky-50 text-sky-700 ring-sky-200",
];

function toneFor(slug: string | undefined): string {
  if (!slug) return TILE_TONES[0];
  let hash = 0;
  for (let i = 0; i < slug.length; i++) hash = (hash + slug.charCodeAt(i)) % 997;
  return TILE_TONES[hash % TILE_TONES.length];
}

function Highlight({ text, term }: { text: string; term: string }) {
  const toks = tokensOf(term);
  if (!toks.length || !text) return <>{text}</>;
  const n = normalizeArabic(text);
  const ranges: [number, number][] = [];
  for (const t of toks) {
    let idx = n.indexOf(t);
    while (idx !== -1) {
      ranges.push([idx, idx + t.length]);
      idx = n.indexOf(t, idx + 1);
    }
  }
  if (!ranges.length) return <>{text}</>;
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    if (merged.length && r[0] <= merged[merged.length - 1][1]) {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
    } else {
      merged.push([r[0], r[1]]);
    }
  }
  const parts: ReactNode[] = [];
  let cursor = 0;
  let key = 0;
  for (const [st, en] of merged) {
    if (st > cursor) parts.push(text.slice(cursor, st));
    parts.push(
      <mark key={key++} className="rounded-[3px] bg-amber-200/80 px-0.5 text-inherit">
        {text.slice(st, en)}
      </mark>,
    );
    cursor = en;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

function normalizeArabic(s: string): string {
  return s
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ك/g, "ك")
    .toLowerCase();
}

const STOPWORDS = new Set([
  "ال", "و", "في", "من", "على", "عن", "هل", "ما", "هذا", "هذه", "كيف",
  "اذا", "إذا", "أن", "ان", "بعد", "قبل", "لا", "لم", "لن", "قد", "ماك",
]);

function tokensOf(raw: string): string[] {
  return normalizeArabic(raw)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function stemAr(word: string): string {
  let w = word;
  for (let i = 0; i < 3; i++) {
    if (w.startsWith("ال")) {
      w = w.slice(2);
      continue;
    }
    if (w.length > 2 && /^[وبلفك]/.test(w)) {
      w = w.slice(1);
      continue;
    }
    break;
  }
  const suffixes = ["هما", "كما", "كم", "كن", "هم", "هن", "نا", "ني", "تي", "ات", "ون", "ين", "ان", "ة", "ه", "ك"];
  for (const suf of suffixes) {
    if (w.length - suf.length >= 2 && w.endsWith(suf)) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  if (w.startsWith("م") && w.replace(/[اوي]/g, "").length >= 3) {
    w = w.slice(1);
  }
  const root = [...w].filter((c) => !"اوي".includes(c)).join("");
  return root.length >= 3 ? root : w;
}

interface SearchIndexItem {
  item: QuestionListItem;
  hay: string;
  stems: Set<string>;
}

function wordsOf(normalized: string): string[] {
  return normalized.split(/[^A-Za-z\u0600-\u06FF0-9]+/).filter((t) => t.length > 1);
}

function tokenMatches(idx: SearchIndexItem, token: string): boolean {
  if (idx.hay.includes(token)) return true;
  const st = stemAr(token);
  for (const s of idx.stems) {
    if (st === s) return true;
  }
  return idx.hay.includes(st);
}

function scoreSearchIndex(idx: SearchIndexItem, toks: string[]): number {
  let score = 0;
  for (const t of toks) {
    if (tokenMatches(idx, t)) score++;
  }
  return score;
}

export function QuestionsExplorer({
  initialQuestions,
  initialQ,
  initialTopic,
  initialPage,
}: ExplorerProps) {
  const dataset = initialQuestions;
  const [query, setQuery] = useState(initialQ);
  const [topic, setTopic] = useState<TopicKey | null>(initialTopic);
  const [page, setPage] = useState(initialPage);
  const searchBarRef = useRef<HTMLInputElement>(null);

  const activeTopic = topic ? topicByKey(topic) : null;
  // Only topics that actually have questions are offered.
  const topicCounts = useMemo(() => {
    const counts = new Map<TopicKey, number>();
    for (const q of dataset) {
      const key = topicForArea(q.practiceArea?.slug);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [dataset]);

  const index = useMemo<SearchIndexItem[]>(
    () =>
      dataset.map((item) => {
        const hay = normalizeArabic(
          `${item.title} ${item.originalQuestion ?? ""} ${item.aiSummary ?? ""}`,
        );
        return { item, hay, stems: new Set(wordsOf(hay).map(stemAr)) };
      }),
    [dataset],
  );

  const filtered = useMemo(() => {
    let entries = index;
    if (topic) entries = entries.filter((e) => topicForArea(e.item.practiceArea?.slug) === topic);
    const toks = tokensOf(query);
    if (toks.length > 0) {
      const scored = entries
        .map((e) => ({ e, s: scoreSearchIndex(e, toks) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s);
      entries = scored.map((x) => x.e);
    }
    return entries.map((e) => e.item);
  }, [index, topic, query]);

  useEffect(() => {
    const s = new URLSearchParams();
    if (topic) s.set("topic", topic);
    if (query.trim()) s.set("q", query.trim());
    if (page > 1) s.set("page", String(page));
    const str = s.toString();
    window.history.replaceState(null, "", `/questions${str ? `?${str}` : ""}`);
  }, [topic, query, page]);

  const typeQuery = (v: string) => {
    setQuery(v);
    setPage(1);
  };
  const selectTopic = (key: TopicKey | null) => {
    setTopic(key);
    setPage(1);
  };
  const applySuggestion = (t: string) => {
    typeQuery(t);
    searchBarRef.current?.focus();
  };
  const clearAll = () => {
    setQuery("");
    setTopic(null);
    setPage(1);
    searchBarRef.current?.focus();
  };
  const goToPage = (p: number) => {
    setPage(p);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const hasFilters = Boolean(query.trim() || topic);

  return (
    <div>
      <div className="relative mb-5">
        <div
          className={cn(
            "flex items-center gap-2 rounded-full border bg-ink-50/90 py-2 pl-3 shadow-sm transition-all sm:gap-3 sm:pl-4",
            "focus-within:border-brand-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-100",
            "hover:border-ink-300",
          )}
        >
          <Search className="h-5 w-5 shrink-0 text-ink-400" />
          <input
            ref={searchBarRef}
            type="text"
            value={query}
            onChange={(e) => typeQuery(e.target.value)}
            placeholder="ابحث عن مسألة قانونية… (مثال: إخلاء مستأجر، رواتب متأخرة، حضانة الأطفال)"
            aria-label="ابحث عن سؤال قانوني"
            className="w-full bg-transparent text-base text-ink-900 outline-none placeholder:text-ink-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => typeQuery("")}
              title="مسح البحث"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink-100 text-ink-500 transition-colors hover:bg-ink-200 hover:text-ink-900"
            >
              <X className="h-4 w-4" />
            </button>
          )}

        </div>
        {!query && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-ink-400">جرّب:</span>
            {SUGGESTIONS.slice(0, 3).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => applySuggestion(s)}
                className="min-h-11 rounded-full border border-ink-200 bg-white px-4 text-xs font-medium text-ink-600 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {dataset.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {[null, ...TOPIC_LIST.filter((t) => topicCounts.get(t.key))].map((t) => {
            const active = (t?.key ?? null) === topic;
            return (
              <button
                key={t?.key ?? "all"}
                type="button"
                aria-pressed={active}
                onClick={() => selectTopic(t?.key ?? null)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border px-4 text-xs font-semibold transition-colors",
                  active
                    ? "border-brand-600 bg-brand-600 text-white"
                    : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50",
                )}
              >
                {t ? t.ar : "الكل"}
                <span className="mr-1.5 opacity-70">({t ? topicCounts.get(t.key) : dataset.length})</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mb-4 flex items-center justify-between gap-3 text-sm">
        <p className="text-ink-600">
          <strong className="font-bold text-ink-900">{filtered.length}</strong> سؤال
          {query.trim() && (
            <>
              {" "}مطابق لـ «<span className="font-semibold text-brand-700">{query.trim()}</span>»
            </>
          )}
          {activeTopic && !query.trim() && (
            <>
              {" "}في موضوع «<span className="font-semibold text-brand-700">{activeTopic.ar}</span>»
            </>
          )}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-600 transition-colors hover:bg-ink-50 hover:text-ink-900"
          >
            <X className="h-3.5 w-3.5" />
            مسح الفلاتر
          </button>
        )}
      </div>

      {pageItems.length === 0 ? (
        <div className="rounded-2xl border border-ink-200 bg-white py-14 text-center shadow-sm">
          <Search className="mx-auto h-12 w-12 text-ink-300" />
          <h2 className="mt-4 text-lg font-semibold text-ink-900">
            {hasFilters ? "لا توجد نتائج مطابقة" : "لا توجد أسئلة بعد"}
          </h2>
          <p className="mt-1 text-sm text-ink-600">
            {hasFilters ? "جرّب كلمات بحث مختلفة أو اختر موضوعاً آخر." : "كن أول من يطرح سؤالاً قانونياً."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={clearAll}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700 transition-colors hover:bg-ink-50"
            >
              <X className="h-4 w-4" />
              مسح الفلاتر
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pageItems.map((qq) => (
              <Link key={qq.id} href={`/questions/${qq.slug}`} className="group h-full">
                <div className="flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-4 shadow-sm transition-all group-hover:-translate-y-0.5 group-hover:border-brand-300 group-hover:shadow-md">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    {qq.practiceArea && (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1",
                          toneFor(qq.practiceArea.slug),
                        )}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                        {qq.practiceArea.nameAr}
                      </span>
                    )}
                    {qq.urgency === "high" && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 ring-1 ring-rose-200">
                        عاجل
                      </span>
                    )}
                  </div>
                  <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-ink-900 transition-colors group-hover:text-brand-700">
                    <Highlight text={qq.title} term={query} />
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-500">
                    <Highlight text={qq.aiSummary || qq.originalQuestion || ""} term={query} />
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-ink-100 pt-3 text-[11px] text-ink-500">
                    <span className="inline-flex items-center gap-1.5 font-bold text-brand-700">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {qq.answerCount} إجابات
                    </span>
                    <span>
                      {qq.user?.name ?? "زائر"} · {formatRelativeTime(qq.createdAt)}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-ink-100 pt-5 text-sm">
              {safePage > 1 ? (
                <button
                  type="button"
                  onClick={() => goToPage(safePage - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-1.5 font-semibold text-ink-700 transition-colors hover:bg-ink-50"
                >
                  <ArrowRight className="h-4 w-4" />
                  السابق
                </button>
              ) : (
                <span />
              )}
              <span className="text-ink-500">
                صفحة {safePage} من {totalPages}
              </span>
              {safePage < totalPages ? (
                <button
                  type="button"
                  onClick={() => goToPage(safePage + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-ink-200 bg-white px-3 py-1.5 font-semibold text-ink-700 transition-colors hover:bg-ink-50"
                >
                  التالي
                  <ArrowLeft className="h-4 w-4" />
                </button>
              ) : (
                <span />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}