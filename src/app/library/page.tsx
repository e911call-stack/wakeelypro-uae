import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { permanentRedirect } from "next/navigation";
import { ChevronLeft, MessageSquare } from "lucide-react";
import { LibrarySearchBox } from "@/components/library/library-search-box";
import { buildLibraryIndex } from "@/lib/library-index";
import { searchLibrary } from "@/lib/library-search";
import { getGuideBySlug } from "@/lib/guides-data";
import { getArticleBySlug } from "@/lib/learn-data";
import { LIBRARY_PAGES, pageHref, visualHref, type LibraryPageEntry } from "@/lib/library";
import { TOPIC_LIST, topicByKey } from "@/lib/topics";

export const metadata: Metadata = {
  title: "الأدلة القانونية | WakeelyPro",
  description: "أدلة عملية تشرح حقوقك وخطواتك في القانون الإماراتي، مرتبة حسب الموضوع.",
  alternates: { canonical: "/library" },
};

type SP = { [key: string]: string | string[] | undefined };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

function content(page: LibraryPageEntry) {
  return (page.kind === "guide" ? getGuideBySlug(page.slug) : getArticleBySlug(page.slug))!;
}

export default async function LibraryPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  // Shared links to a single visual, from the old tabbed library.
  const oldVisual = visualHref(first(sp.infographic));
  if (oldVisual) permanentRedirect(oldVisual);

  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const query = (first(sp.q) ?? "").trim();
  const docs = buildLibraryIndex();
  const results = query ? searchLibrary(docs, query, 60) : [];

  return (
    <div className="container-page overflow-x-hidden py-8 sm:py-10">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">{t("الأدلة القانونية", "Legal Guides")}</h1>
        <p className="mt-2 text-sm text-ink-600">
          {t("اختر موضوع مشكلتك لتعرف حقوقك وخطوتك التالية.", "Pick your problem to see your rights and your next step.")}
        </p>
      </header>

      <LibrarySearchBox docs={docs} locale={locale} initialQuery={query} />

      {!query && (
        <nav aria-label={t("المواضيع", "Topics")} className="-mt-3 mb-5 flex gap-2 overflow-x-auto pb-2 md:hidden">
          {TOPIC_LIST.filter((topic) => LIBRARY_PAGES.some((p) => p.topic === topic.key)).map((topic) => (
            <a key={topic.key} href={`#${topic.key}`} className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-ink-200 bg-white px-4 text-xs font-semibold text-ink-700">
              {topic[locale]}
            </a>
          ))}
        </nav>
      )}

      {query ? (
        <section aria-live="polite">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-ink-900">
              {t(`نتائج البحث عن «${query}» (${results.length})`, `Results for “${query}” (${results.length})`)}
            </h2>
            <Link href="/library" className="text-sm font-semibold text-brand-700 hover:underline">
              {t("مسح البحث", "Clear search")}
            </Link>
          </div>
          {results.length === 0 ? (
            <p className="rounded-2xl bg-ink-50 p-6 text-center text-sm text-ink-600">
              {t("لم نجد نتائج. جرّب كلمة أخرى.", "No results. Try another word.")}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {results.map(({ doc }) => (
                <li key={doc.id}>
                  <Link href={doc.href} className="block rounded-2xl border border-ink-200 bg-white p-4 hover:border-brand-300">
                    <span className="block text-xs font-semibold text-brand-700">{topicByKey(doc.topic)[locale]}</span>
                    <span className="mt-1 block font-bold text-ink-900">{doc.title[locale]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <div className="mx-auto grid max-w-5xl gap-5 md:grid-cols-2">
          {TOPIC_LIST.map((topic) => {
            const pages = LIBRARY_PAGES.filter((p) => p.topic === topic.key);
            if (pages.length === 0) return null;
            return (
              <section key={topic.key} id={topic.key} className="scroll-mt-24 rounded-2xl border border-ink-200 bg-white p-5">
                <h2 className="text-lg font-extrabold text-ink-900">{topic[locale]}</h2>
                <ul className="mt-3 divide-y divide-ink-100">
                  {pages.map((page) => (
                    <li key={page.slug}>
                      <Link href={pageHref(page)} className="flex items-center justify-between gap-3 py-3 text-sm font-semibold leading-7 text-ink-700 hover:text-brand-700">
                        {content(page).title[locale]}
                        <ChevronLeft aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-400 ltr:rotate-180" />
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href={`/questions?topic=${topic.key}`} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {t("أسئلة في هذا الموضوع", "Questions on this topic")}
                </Link>
              </section>
            );
          })}
        </div>
      )}

      <p className="mx-auto mt-8 max-w-3xl text-center text-xs leading-6 text-ink-500">
        {t(
          "هذه الأدلة للتوعية العامة ولا تغني عن مراجعة النص القانوني النافذ أو استشارة محامٍ مرخّص.",
          "These guides are for general awareness and do not replace the law in force or advice from a licensed lawyer.",
        )}
      </p>
    </div>
  );
}
