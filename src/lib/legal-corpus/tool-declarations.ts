/**
 * Gemini function declarations for the self-hosted UAE law tools.
 *
 * This file is intentionally free of `import "server-only"` so it can be
 * imported from non-server contexts (tests, scripts) without throwing.
 * The declarations themselves are pure data — they describe the tool
 * signatures to Gemini but contain no executable code that touches the DB.
 *
 * Corpus content note: entries are short Arabic excerpts summarising the
 * official UAE Legislation Portal texts (see data/uae-corpus.ts for the
 * sourcing policy). The Arabic official text prevails — always surface
 * `sourceUrl` alongside any excerpt.
 */

import { SchemaType, type FunctionDeclaration } from "@google/generative-ai";

export const UAE_LAW_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_uae_legislation",
    description:
      "Hybrid search over the LOCAL UAE legal corpus (pgvector + text): federal laws plus Dubai and Abu Dhabi local entries. " +
      "Returns corpus excerpt text + status + jurisdictionCode (AE = federal, AE-DU = Dubai, AE-AZ = Abu Dhabi) + sourceUrl. Use this to find which articles relate to a topic.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: { type: SchemaType.STRING, description: "Arabic or English free-text query (e.g. \"الإجازة السنوية\", \"annual leave\", or an official law number like \"33/2021\" / \"law 33 of 2021\" / \"مرسوم بقانون 33 لسنة 2021\")." },
        limit: { type: SchemaType.INTEGER, description: "Max results, 1..20. Default 5." },
        lawType: { type: SchemaType.STRING, description: "Optional filter: labor | rental | traffic | consumer | family | civil | constitutional | commercial." },
        jurisdictionCode: { type: SchemaType.STRING, description: "Optional jurisdiction filter: AE (federal) | AE-DU (Dubai) | AE-AZ (Abu Dhabi). Omit to search all." },
      },
      required: ["query"],
    },
  },
  {
    name: "get_uae_provision",
    description:
      "Fetch a single provision from the LOCAL corpus by law name + article number. " +
      "Returns the corpus excerpt, status, effective dates, jurisdictionCode, and source URL.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        lawName: { type: SchemaType.STRING, description: "Arabic or English law name, e.g. \"قانون تنظيم علاقات العمل الاتحادي\" or \"Federal Labour Law 33/2021\", or an official law number: \"33/2021\", \"law 33 of 2021\", \"مرسوم بقانون 33 لسنة 2021\"." },
        articleNumber: { type: SchemaType.STRING, description: "Article number exactly as it appears in the corpus, e.g. \"المادة 29\"." },
      },
      required: ["lawName"],
    },
  },
  {
    name: "validate_uae_citation",
    description:
      "Validate a free-text legal citation against the LOCAL UAE corpus. Parses Arabic + English " +
      "formats, returns whether the citation exists, its current status, and warnings if amended / repealed / superseded.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        citation: { type: SchemaType.STRING, description: "Free-text citation, e.g. \"المادة 29 من قانون تنظيم علاقات العمل الاتحادي\" or \"Labour Law Article 29\"." },
      },
      required: ["citation"],
    },
  },
  {
    name: "check_uae_law_currency",
    description:
      "Check whether a specific provision is still in force. Returns status, amendment chain, " +
      "and supersession info. Use this BEFORE citing an article in `sources`.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        lawName: { type: SchemaType.STRING },
        articleNumber: { type: SchemaType.STRING },
      },
      required: ["lawName"],
    },
  },
  {
    name: "build_uae_legal_stance",
    description:
      "Compose a grounded legal stance for a question by combining corpus search + currency checks. " +
      "Returns a bilingual (ar/en) stance, grounding provisions, and caveats. Use for legal Q&A.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        question: { type: SchemaType.STRING, description: "The user's legal question, in Arabic or English." },
        limit: { type: SchemaType.INTEGER, description: "Max grounding provisions. Default 5." },
        jurisdictionCode: { type: SchemaType.STRING, description: "Optional jurisdiction filter: AE (federal) | AE-DU (Dubai) | AE-AZ (Abu Dhabi). Omit to search all." },
      },
      required: ["question"],
    },
  },
];
