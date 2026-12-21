import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ArticlesPanel } from "@/components/library/articles-panel";
import { GuidesPanel } from "@/components/library/guides-panel";
import { UnderstandPanel } from "@/components/library/understand-panel";
import { LibrarySearchBox } from "@/components/library/library-search-box";
import { buildLibraryIndex } from "@/lib/library-index";
import { searchLibrary } from "@/lib/library-search";
import {
  LIBRARY_TABS,
  LIBRARY_TAB_LABELS,
  libraryHref,
  parseLibraryTab,
  type LibraryTab,
} from "@/lib/library";

export const metadata: Metadata = {
  title: "المكتبة القانونية | WakeelyPro",
  description:
    "المكتبة القانونية: شروحات بصرية، أدلة خطوة بخطوة، ومقالات تشرح حقوقك في القانون الإماراتي.",
  alternates: { canonical: "/library" },
};

type SP = { [key: string]: string | string[] | undefined };

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

const TAB_ORDER: LibraryTab[] = [...LIBRARY_TABS];

const TYPE_LABEL = {
  guide: { ar: "ماذا أفعل؟", en: "What do I do?" },
  infographic: { ar: "افهم القانون", en: "Understand the law" },
  article: { ar: "المقالات", en: "Articles" },
} as const;

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const locale = await getLocale();
  const sp = await searchParams;
  const tab = parseLibraryTab(sp.tab);
  const rawQuery = Array.isArray(sp.q) ? sp.q[0] : sp.q;
  const query = (rawQuery ?? "").trim();

  const docs = buildLibraryIndex();
  const results = query ? searchLibrary(docs, query, 60) : [];

  return (
    <div className="container-page overflow-x-hidden py-8 sm:py-10">
      <LibrarySearchBox docs={docs} locale={locale} initialQuery={query} />

      {query ? (
        <section aria-live="polite">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-ink-900">
              {locale === "ar"
                ? `نتائج البحث عن «${query}» (${results.length})`
                : `Results for “${query}” (${results.length})`}
            </h2>
            <Link href="/library" className="text-sm font-semibold text-brand-700 hover:underline">
              {locale === "ar" ? "مسح البحث" : "Clear search"}
            </Link>
          </div>
          {results.length === 0 ? (
            <p className="rounded-2xl bg-ink-50 p-6 text-center text-sm text-ink-600">
              {locale === "ar"
                ? "لم نجد نتائج. جرّب كلمة أخرى، أو تصفّح الأقسام أدناه."
                : "No results. Try another word, or browse the sections below."}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {results.map(({ doc }) => (
                <li key={doc.id}>
                  <Link href={doc.href} className="block rounded-2xl border border-ink-200 bg-white p-4 hover:border-brand-300">
                    <span className="block text-xs font-semibold text-brand-700">{TYPE_LABEL[doc.type][locale]}</span>
                    <span className="mt-1 block font-bold text-ink-900">{locale === "ar" ? doc.title.ar : doc.title.en}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <nav
            aria-label={locale === "ar" ? "أقسام المكتبة القانونية" : "Legal library sections"}
            className="mx-auto mb-8 flex max-w-3xl flex-wrap justify-center gap-2 rounded-2xl bg-ink-50 p-1.5"
          >
            {TAB_ORDER.map((key) => {
              const active = key === tab;
              const label = LIBRARY_TAB_LABELS[key][locale];
              return (
                <Link
                  key={key}
                  href={libraryHref(key)}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "rounded-xl bg-white px-4 py-2 text-sm font-bold text-brand-700 shadow-sm"
                      : "rounded-xl px-4 py-2 text-sm font-semibold text-ink-600 hover:text-brand-700"
                  }
                >
                  {label}
                </Link>
              );
            })}
          </nav>

          {tab === "understand" && <UnderstandPanel searchParams={searchParams} />}
          {tab === "guides" && <GuidesPanel searchParams={searchParams} />}
          {tab === "articles" && <ArticlesPanel searchParams={searchParams} />}
        </>
      )}
    </div>
  );
}
