/**
 * Law-lookup tools for the live voice call (pure data — safe to import anywhere).
 *
 * These let the voice concierge read the platform's own UAE law corpus
 * (the RAG layer in src/lib/legal-corpus). Anonymous visitors get a small
 * free allowance, then must sign in — see src/lib/voice-live/free-quota.ts.
 */

export const LAW_TOOL_NAMES = ["search_uae_law", "get_uae_article"] as const;
export type LawToolName = (typeof LAW_TOOL_NAMES)[number];

export function isLawTool(name: unknown): name is LawToolName {
  return typeof name === "string" && (LAW_TOOL_NAMES as readonly string[]).includes(name);
}

/** Free law lookups for a visitor who is not signed in. */
export const FREE_LAW_LOOKUPS = 3;

export const LAW_TYPES = [
  "labor",
  "rental",
  "civil",
  "traffic",
  "consumer",
  "family",
  "constitutional",
  "commercial",
  "social",
  "criminal",
] as const;

/** Gemini Live function declarations (same shape as the concierge tools). */
export const LAW_FUNCTION_DECLARATIONS = [
  {
    name: "search_uae_law",
    description:
      "Search the platform's own library of UAE legislation by topic, keyword or law name and get back the most relevant articles (corpus excerpt + whether still in force + source URL). Use for ANY question about what UAE law says, a right, a rule, a penalty or a procedure. Pass the caller's question or topic as the query, in Arabic or English.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description:
            'The topic or question, e.g. "إجازة الأمومة" or "notice period before eviction". Official law numbers also work as queries: "law 33 of 2021", "مرسوم بقانون 33 لسنة 2021" or "33/2021" return that law\'s articles.',
        },
        lawType: {
          type: "STRING",
          enum: [...LAW_TYPES],
          description: "Optional area filter: labor, rental, civil, traffic, consumer, family, constitutional, commercial, social.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_uae_article",
    description:
      "Fetch ONE specific article excerpt from the platform's UAE law library by law name and article number (e.g. law \"قانون تنظيم علاقات العمل الاتحادي\", article \"29\"). Use when the caller names a specific law and article.",
    parameters: {
      type: "OBJECT",
      properties: {
        lawName: { type: "STRING", description: 'Law name in Arabic or English, e.g. "قانون تنظيم علاقات العمل الاتحادي" or "Federal Labour Law 33/2021", or an official law number: "33/2021", "law 33 of 2021", "مرسوم بقانون 33 لسنة 2021".' },
        articleNumber: { type: "STRING", description: 'Article number, e.g. "32" or "المادة 32".' },
      },
      required: ["lawName", "articleNumber"],
    },
  },
] as const;
