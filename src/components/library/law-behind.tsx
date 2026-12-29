import { Scale } from "lucide-react";
import { LearnContent } from "@/components/learn-content";
import type { LearnArticle } from "@/lib/learn-data";

/** A merged article, shown inside its guide. */
export function LawBehind({ article, locale }: { article: LearnArticle; locale: "ar" | "en" }) {
  return (
    <section id="law" className="mt-10 border-t border-ink-200 pt-8">
      <h2 className="flex items-center gap-2 text-xl font-extrabold text-ink-900">
        <Scale className="h-5 w-5 text-brand-700" />
        {locale === "ar" ? "القانون وراء ذلك" : "The law behind it"}
      </h2>
      <p className="mb-5 mt-1 text-sm text-ink-500">{article.title[locale]}</p>
      <LearnContent blocks={article.content} />
      {article.lawReferences.length > 0 && (
        <ul className="mt-5 space-y-2">
          {article.lawReferences.map((l, i) => (
            <li key={i} className="rounded-lg bg-ink-50 p-3 text-sm">
              <span className="font-semibold text-ink-900">
                {l.name} رقم {l.number} لسنة {l.year}
              </span>
              {l.article && <span className="block text-xs text-ink-500">{l.article}</span>}
              {l.url && (
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="block text-xs font-semibold text-brand-700 hover:underline">
                  المصدر الرسمي
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
