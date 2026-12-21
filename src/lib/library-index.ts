// Builds the searchable list of everything in the Legal Library.
// Server-side only: it reads the content files and returns small plain objects.
import { ARTICLES } from "@/lib/learn-data";
import { GUIDES } from "@/lib/guides-data";
import { INFOGRAPHICS } from "@/lib/infographics";
import type { SearchDoc } from "@/lib/library-search";

export function buildLibraryIndex(): SearchDoc[] {
  const articles: SearchDoc[] = ARTICLES.map((a) => ({
    id: `article:${a.slug}`,
    type: "article",
    href: `/learn/${a.slug}`,
    title: a.title,
    text: [
      a.excerpt.ar,
      a.excerpt.en,
      a.tags.join(" "),
      a.keyQuestions.join(" "),
      a.lawReferences.map((l) => l.name).join(" "),
    ].join(" "),
  }));
  const guides: SearchDoc[] = GUIDES.map((g) => ({
    id: `guide:${g.slug}`,
    type: "guide",
    href: `/guides/${g.slug}`,
    title: g.title,
    text: [g.excerpt.ar, g.excerpt.en, g.tags.join(" ")].join(" "),
  }));
  const infographics: SearchDoc[] = INFOGRAPHICS.map((i) => ({
    id: `infographic:${i.slug}`,
    type: "infographic",
    href: `/easy-law/${i.slug}`,
    title: i.title,
    text: [i.description.ar, i.description.en, i.tags.join(" "), i.topics.map((t) => t.ar).join(" ")].join(" "),
  }));
  return [...guides, ...infographics, ...articles];
}
