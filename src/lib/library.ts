// ---------------------------------------------------------------------------
// Legal Guides: one page at /library, grouped by topic.
//
// Each subject has ONE page. Visuals and articles that repeated a guide are
// shown inside that page, and their old addresses redirect to it.
// ---------------------------------------------------------------------------
import type { TopicKey } from "@/lib/topics";

export type LibraryPageEntry = {
  kind: "guide" | "article";
  slug: string;
  topic: TopicKey;
  /** Infographic slug shown at the top of the page. */
  visual?: string;
  /** Article slug shown as "the law behind it" (guide pages only). */
  article?: string;
};

export const LIBRARY_PAGES: LibraryPageEntry[] = [
  { kind: "guide", slug: "unpaid-wages-labor-complaint", topic: "work", visual: "uae-labor-rights-steps", article: "uae-labor-essentials-33-2021" },
  { kind: "guide", slug: "rental-dispute-uae", topic: "renting" },
  { kind: "article", slug: "uae-rental-registration-ejari-tawtheeq", topic: "renting", visual: "uae-lease-registration" },
  { kind: "guide", slug: "co-ownership-common-parts-uae", topic: "property" },
  { kind: "guide", slug: "usufruct-vs-ownership-uae", topic: "property" },
  { kind: "guide", slug: "property-defects-warranty-uae", topic: "property" },
  { kind: "guide", slug: "returned-cheque-claim", topic: "money", visual: "uae-returned-cheques" },
  { kind: "guide", slug: "consumer-defective-product", topic: "consumer", visual: "uae-consumer-defect-steps", article: "uae-consumer-protection-15-2020" },
  { kind: "guide", slug: "received-court-or-enforcement-notice", topic: "courts", visual: "uae-court-notice-steps" },
  { kind: "guide", slug: "false-testimony-complaint", topic: "courts", visual: "false-testimony-uae" },
  { kind: "article", slug: "uae-family-law-map", topic: "family" },
  { kind: "article", slug: "uae-traffic-law-14-2024-basics", topic: "traffic" },
];

export function pageHref(page: LibraryPageEntry): string {
  return page.kind === "guide" ? `/guides/${page.slug}` : `/learn/${page.slug}`;
}

export function findPage(kind: LibraryPageEntry["kind"], slug: string) {
  return LIBRARY_PAGES.find((p) => p.kind === kind && p.slug === slug);
}

/** Where an old infographic address now lives. */
export function visualHref(infographicSlug: string | undefined): string | null {
  const page = LIBRARY_PAGES.find((p) => p.visual === infographicSlug);
  return infographicSlug && page ? pageHref(page) : null;
}

/** The guide that now contains a merged article, if it was merged. */
export function mergedArticleHref(articleSlug: string): string | null {
  const page = LIBRARY_PAGES.find((p) => p.article === articleSlug);
  return page ? pageHref(page) : null;
}
