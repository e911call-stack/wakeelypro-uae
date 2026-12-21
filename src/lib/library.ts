// ---------------------------------------------------------------------------
// Legal Library hub — one place for everything that explains the law.
//
// The hub lives at /library and has three tabs:
//   understand → infographics ("افهم القانون")      was /easy-law
//   guides     → step-by-step guides ("ماذا أفعل؟") was /guides
//   articles   → library articles ("المقالات")       was /learn
//
// Detail pages keep their own addresses (/easy-law/<slug>, /guides/<slug>,
// /learn/<slug>) so existing links and shared links keep working.
// ---------------------------------------------------------------------------

export const LIBRARY_TABS = ["understand", "guides", "articles"] as const;
export type LibraryTab = (typeof LIBRARY_TABS)[number];
export const DEFAULT_LIBRARY_TAB: LibraryTab = "understand";

export const LIBRARY_TAB_LABELS: Record<LibraryTab, { ar: string; en: string }> = {
  understand: { ar: "افهم القانون", en: "Understand the law" },
  guides: { ar: "ماذا أفعل؟", en: "What do I do?" },
  articles: { ar: "المقالات", en: "Articles" },
};

type SearchValue = string | string[] | undefined;
export type SearchParamsLike = Record<string, SearchValue>;

/** Accepts only known tab names; anything else falls back to the default tab. */
export function parseLibraryTab(value: SearchValue): LibraryTab {
  const first = Array.isArray(value) ? value[0] : value;
  return (LIBRARY_TABS as readonly string[]).includes(first ?? "")
    ? (first as LibraryTab)
    : DEFAULT_LIBRARY_TAB;
}

/** Builds a hub link, e.g. libraryHref("guides") → "/library?tab=guides". */
export function libraryHref(tab: LibraryTab = DEFAULT_LIBRARY_TAB, extra?: SearchParamsLike): string {
  const params = new URLSearchParams();
  params.set("tab", tab);
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (key === "tab" || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item) params.append(key, item);
    }
  }
  return `/library?${params.toString()}`;
}

/** The three old list addresses and the tab each one moved to. */
const LEGACY_SECTION_TAB: Record<"learn" | "guides" | "easy-law", LibraryTab> = {
  learn: "articles",
  guides: "guides",
  "easy-law": "understand",
};

/**
 * Where an old list address (/learn, /guides, /easy-law) should send people.
 * Keeps any filters or deep-link values (?cat=, ?q=, ?infographic=).
 */
export function legacyListRedirect(
  section: keyof typeof LEGACY_SECTION_TAB,
  searchParams: SearchParamsLike,
): string {
  return libraryHref(LEGACY_SECTION_TAB[section], searchParams);
}
