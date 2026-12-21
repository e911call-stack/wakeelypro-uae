"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { searchLibrary, type SearchDoc } from "@/lib/library-search";

const TYPE_LABEL: Record<SearchDoc["type"], { ar: string; en: string }> = {
  guide: { ar: "ماذا أفعل؟", en: "What do I do?" },
  infographic: { ar: "افهم القانون", en: "Understand the law" },
  article: { ar: "المقالات", en: "Articles" },
};

/** Search box with a live dropdown of the best matches as the user types. */
export function LibrarySearchBox({
  docs,
  locale,
  initialQuery,
}: {
  docs: SearchDoc[];
  locale: "ar" | "en";
  initialQuery: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const suggestions = useMemo(
    () => (query.trim().length >= 2 ? searchLibrary(docs, query, 6) : []),
    [docs, query],
  );

  const resultsHref = `/library?q=${encodeURIComponent(query.trim())}`;

  return (
    <div className="relative mx-auto mb-8 max-w-2xl">
      <form
        action="/library"
        method="get"
        role="search"
        onSubmit={() => setOpen(false)}
        className="relative"
      >
        <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
        <input
          type="search"
          name="q"
          value={query}
          autoComplete="off"
          aria-label={t("ابحث في المكتبة القانونية", "Search the legal library")}
          placeholder={t("اكتب سؤالك أو كلمة مثل: إيجار، راتب، شيك...", "Type a question or word, e.g. rent, salary, check...")}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (!open || suggestions.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => (i + 1) % suggestions.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
            } else if (e.key === "Enter") {
              const pick = suggestions[active];
              if (pick) {
                e.preventDefault();
                window.location.href = pick.doc.href;
              }
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="w-full rounded-2xl border border-ink-200 bg-white ps-11 pe-4 py-3 text-sm text-ink-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
      </form>

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-lg"
        >
          {suggestions.map((s, i) => (
            <li key={s.doc.id} role="option" aria-selected={i === active}>
              <Link
                href={s.doc.href}
                className={`block px-4 py-2.5 text-sm ${i === active ? "bg-brand-50" : "hover:bg-ink-50"}`}
              >
                <span className="block font-semibold text-ink-900">{locale === "ar" ? s.doc.title.ar : s.doc.title.en}</span>
                <span className="block text-xs text-ink-500">{TYPE_LABEL[s.doc.type][locale]}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link href={resultsHref} className="block border-t border-ink-100 px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-ink-50">
              {t("عرض كل النتائج", "See all results")}
            </Link>
          </li>
        </ul>
      )}
    </div>
  );
}
