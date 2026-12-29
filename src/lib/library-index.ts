// Builds the searchable list of everything in Legal Guides: one entry per page,
// including the text of any visual or article merged into it.
// Server-side only: it reads the content files and returns small plain objects.
import { getArticleBySlug } from "@/lib/learn-data";
import { getGuideBySlug } from "@/lib/guides-data";
import { getInfographicBySlug } from "@/lib/infographics";
import { LIBRARY_PAGES, pageHref } from "@/lib/library";
import type { SearchDoc } from "@/lib/library-search";

export function buildLibraryIndex(): SearchDoc[] {
  return LIBRARY_PAGES.map((page) => {
    const guide = page.kind === "guide" ? getGuideBySlug(page.slug) : undefined;
    const article = getArticleBySlug(page.kind === "article" ? page.slug : (page.article ?? ""));
    const visual = page.visual ? getInfographicBySlug(page.visual) : undefined;
    const text = [
      guide && [guide.excerpt.ar, guide.excerpt.en, ...guide.tags],
      article && [
        article.title.ar,
        article.title.en,
        article.excerpt.ar,
        article.excerpt.en,
        ...article.tags,
        ...article.keyQuestions,
        ...article.lawReferences.map((l) => l.name),
      ],
      visual && [
        visual.title.ar,
        visual.title.en,
        visual.description.ar,
        visual.description.en,
        ...visual.tags,
        ...visual.topics.map((t) => t.ar),
      ],
    ]
      .flatMap((part) => part || [])
      .join(" ");
    return {
      id: `${page.kind}:${page.slug}`,
      topic: page.topic,
      href: pageHref(page),
      title: (guide ?? article)!.title,
      text,
    };
  });
}
