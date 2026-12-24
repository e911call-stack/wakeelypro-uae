import "server-only";

/**
 * Self-hosted UAE law adapter.
 *
 * This is the ONLY surface the rest of the app (API routes, Gemini tool loop,
 * future UAE/Saudi corpora) should talk to for statute retrieval. It hides:
 *
 *   - pgvector / Prisma access
 *   - embedding generation (delegated to ai-gemini.ts)
 *   - citation parsing (Arabic + English)
 *   - status / amendment / supersession rules
 *
 * Hard rule: this module NEVER sends user documents or personal content to
 * any external service. The only outbound network call is to Google's
 * embedding endpoint (server-side, key in header) and only when a vector
 * search is requested. All statute text comes from the local LegalCorpus
 * table.
 *
 * Extendability: the adapter is parametric on a "jurisdiction" so a future
 * `uae-law.ts` / `saudi-law.ts` can reuse the exact same interface and
 * downstream tool loop.
 */

import {prisma} from "@/lib/db";
import type {LegalCorpusStatus, Provision, SearchResult, CurrencyReport, CitationValidation, LegalStance} from "./types";
import {parseArticleNumber, statusWarnings, statusLabelAr, statusLabelEn, isCurrencyConfirmed} from "./pure";
import {extractLawNumber} from "./law-number";
import {LegalToolError, Result, okResult, errResult, errInvalidInput, errTimeout, errDatabaseUnavailable, errInternal} from "./errors";

const TOOL_TIMEOUT_MS = 8_000; // hard cap; never block the request longer than this

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Wrap a promise with a hard timeout so a slow DB / embed call can never
 *  block the document analysis flow. */
function withTimeout<T>(p: Promise<T>, tool: string, ms = TOOL_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(errTimeout(tool, `Timed out after ${ms}ms`)),
      ms,
    );
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** metadata.verified → boolean|null (null = not recorded). */
function metadataVerified(metadata: unknown): boolean | null {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const v = (metadata as Record<string, unknown>).verified;
    if (v === true || v === false) return v;
  }
  return null;
}

/** Article-number lookup candidates, incl. the parenthesised bulk-export form. */
function articleCandidates(articleNumber: string | null): string[] {
  if (!articleNumber) return [];
  const bare = articleNumber.replace(/^(?:المادة|Article)\s*\(?\s*/i, "").replace(/\)\s*$/, "").trim();
  const candidates = [articleNumber, `المادة ${articleNumber}`, `Article ${articleNumber}`];
  if (/^\d/.test(bare)) {
    candidates.push(`Article (${bare})`, `المادة (${bare})`, `المادة ${bare}`, `Article ${bare}`);
  }
  return [...new Set(candidates)];
}

/** Convert a Prisma LegalCorpus row to the normalised Provision shape. */
function rowToProvision(r: {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  jurisdictionCode?: string | null;
  lawNumber: string | null;
  lawType: string;
  articleNumber: string | null;
  title: string | null;
  content: string;
  status: LegalCorpusStatus;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  amendedBy: string | null;
  supersededBy: string | null;
  sourceUrl: string | null;
  lastCheckedAt: Date | null;
  updatedAt: Date;
  metadata?: unknown;
}): Provision {
  return {
    id: r.id,
    lawName: r.lawName,
    lawNameEn: r.lawNameEn,
    jurisdictionCode: r.jurisdictionCode ?? "AE",
    lawNumber: r.lawNumber,
    lawType: r.lawType,
    articleNumber: r.articleNumber,
    title: r.title,
    content: r.content,
    status: r.status,
    effectiveFrom: r.effectiveFrom ? r.effectiveFrom.toISOString() : null,
    effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
    amendedBy: r.amendedBy,
    supersededBy: r.supersededBy,
    sourceUrl: r.sourceUrl,
    lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
    updatedAt: r.updatedAt.toISOString(),
    verified: metadataVerified(r.metadata),
  };
}

/** Pull the article number out of an Arabic or English citation string.
 *  Returns the bare number / code (e.g. "32", "67", "47 (تسوية ودية)") or null.
 *  Pure function — see `./pure.ts` for the implementation. */
// re-exported so existing direct imports from uae-law still work
export { parseArticleNumber, statusLabelAr, statusLabelEn } from "./pure";

/** Pull the law name out of an Arabic or English citation string.
 *  Matches the longest known law name from the DB. */
async function resolveLawName(citation: string, tool: string): Promise<string | null> {
  if (!citation) return null;
  // Pull the distinct law names from the DB so we always match what's
  // actually seeded (handles future additions without code changes).
  let lawNames: string[];
  try {
    const rows = await withTimeout(
      prisma.legalCorpus.findMany({
        where: {},
        select: { lawName: true },
        distinct: ["lawName"],
      }),
      tool,
    );
    lawNames = rows.map((r) => r.lawName);
  } catch (e) {
    if (e instanceof LegalToolError) throw e;
    throw errDatabaseUnavailable(tool, "Could not load law names", e);
  }
  // Longest first so we prefer the most specific match.
  const sorted = [...lawNames, ...lawNames.map((n) => n.replace("الإماراتي", "").trim())]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const lower = citation.toLowerCase();
  for (const name of sorted) {
    if (citation.includes(name)) return name;
    if (lower.includes(name.toLowerCase())) return name;
  }
  return null;
}

/**
 * Resolve a canonical law number ("33/2021") to the stored Arabic law name.
 * Prefers the dedicated lawNumber column; falls back to lawNameEn, which
 * embeds the number for seeded laws ("UAE Labour Law (Law 33/2021)")
 * so pre-migration rows still resolve. Best-effort: any failure (including
 * a missing lawNumber column before the migration runs) returns null and
 * callers fall back to their previous name-based matching.
 */
async function resolveLawNameByNumber(lawNumber: string, tool: string): Promise<string | null> {
  try {
    const byNumber = await withTimeout(
      prisma.legalCorpus.findFirst({
        where: { lawNumber },
        select: { lawName: true },
        orderBy: { updatedAt: "desc" },
      }),
      tool,
    );
    if (byNumber) return byNumber.lawName;
    const byNameEn = await withTimeout(
      prisma.legalCorpus.findFirst({
        where: { lawNameEn: { contains: lawNumber, mode: "insensitive" } },
        select: { lawName: true },
        orderBy: { updatedAt: "desc" },
      }),
      tool,
    );
    return byNameEn?.lawName ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Tool 1: searchLegislation
// ---------------------------------------------------------------------------

/**
 * Hybrid statute search:
 *   - If Gemini embeddings are available, run vector similarity search via
 *     `matchLegalCorpus()` (the existing pgvector function).
 *   - Always run a text fallback (Postgres ILIKE on lawName + title + content)
 *     so the tool still returns useful results when embeddings are not seeded
 *     or the query is a citation / proper noun.
 *   - Merge + de-duplicate by id, capping at `limit`.
 */
export async function searchLegislation(
  query: string,
  opts: { limit?: number; lawType?: string; jurisdiction?: string; jurisdictionCode?: string } = {},
): Promise<Result<SearchResult[]>> {
  const tool = "search_uae_legislation";
  const limit = Math.max(1, Math.min(opts.limit ?? 5, 20));
  const jurisdiction = (opts.jurisdictionCode ?? opts.jurisdiction)?.trim().toUpperCase() || undefined;

  if (!query || query.trim().length < 2) {
    return errResult(errInvalidInput(tool, "Query must be at least 2 characters."));
  }

  const results = new Map<string, SearchResult>();

  // 1. Vector path — lazy-import to avoid pulling the Gemini SDK into cold
  //    starts that don't need it.
  try {
    const { matchLegalCorpus } = await import("@/lib/ai-gemini");
    const vecMatches = await withTimeout(matchLegalCorpus(query, limit, jurisdiction), tool);
    for (const m of vecMatches) {
      // Fetch the full row to get status + sourceUrl (matchLegalCorpus returns a subset).
      const row = await prisma.legalCorpus.findUnique({
        where: { id: m.id },
        select: {
          lawNameEn: true,
          jurisdictionCode: true,
          lawNumber: true,
          status: true,
          sourceUrl: true,
          effectiveFrom: true,
          metadata: true,
        },
      });
      // Defence in depth: never surface another jurisdiction's rows when scoped.
      if (jurisdiction && row && (row.jurisdictionCode ?? "AE") !== jurisdiction) continue;
      results.set(m.id, {
        id: m.id,
        lawName: m.lawName,
        lawNameEn: row?.lawNameEn ?? null,
        jurisdictionCode: row?.jurisdictionCode ?? "AE",
        lawNumber: row?.lawNumber ?? null,
        lawType: m.lawType,
        articleNumber: m.articleNumber,
        title: m.title,
        content: m.content,
        status: (row?.status ?? "in_force") as LegalCorpusStatus,
        score: typeof m.similarity === "number" ? m.similarity : 0.5,
        sourceUrl: row?.sourceUrl ?? null,
        effectiveFrom: row?.effectiveFrom ? row.effectiveFrom.toISOString() : null,
        verified: metadataVerified(row?.metadata),
      });
    }
  } catch (e) {
    // Vector path is best-effort — fall through to text search.
    if (e instanceof LegalToolError && e.kind === "timeout") {
      // Don't swallow timeouts silently — log so the operator notices.
      console.warn(`[${tool}] vector search timed out, falling back to text search`);
    } else if (e instanceof LegalToolError) {
      console.warn(`[${tool}] vector search error: ${e.kind} — ${e.message}`);
    } else {
      console.warn(`[${tool}] vector search unexpected error:`, e instanceof Error ? e.message : String(e));
    }
  }

  // 2. Text path — always run, even if vector path returned matches, to
  //    catch exact-name / exact-article queries the embedding may miss.
  try {
    const lawNumber = extractLawNumber(query);
    const textRows = await withTimeout(
      prisma.legalCorpus.findMany({
        where: {
          // Search terms are OR-matched; lawType/jurisdiction are AND filters
          // (previously lawType sat inside the OR, expanding results instead
          // of narrowing them, and jurisdiction was ignored entirely).
          AND: [
            {
              OR: [
                { lawName: { contains: query, mode: "insensitive" } },
                { lawNameEn: { contains: query, mode: "insensitive" } },
                { title: { contains: query, mode: "insensitive" } },
                { content: { contains: query, mode: "insensitive" } },
                // Official law number ("law 33 of 2021" / "قانون رقم 33 لسنة 2021" /
                // "33/2021"): match the dedicated column, plus lawNameEn for rows
                // seeded before the column existed ("… (Law 33/2021)").
                ...(lawNumber
                  ? [
                      { lawNumber },
                      { lawNameEn: { contains: lawNumber, mode: "insensitive" as const } },
                    ]
                  : []),
              ],
            },
            ...(opts.lawType ? [{ lawType: opts.lawType }] : []),
            ...(jurisdiction ? [{ jurisdictionCode: jurisdiction }] : []),
          ],
        },
        take: limit * 2,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          lawName: true,
          lawNameEn: true,
          jurisdictionCode: true,
          lawNumber: true,
          lawType: true,
          articleNumber: true,
          title: true,
          content: true,
          status: true,
          sourceUrl: true,
          effectiveFrom: true,
          metadata: true,
        },
      }),
      tool,
    );
    for (const r of textRows) {
      const existing = results.get(r.id);
      // Text matches get a flat 0.6 score; if vector already found them,
      // boost the score (hybrid signal).
      if (existing) {
        existing.score = Math.min(1, existing.score + 0.15);
      } else {
        results.set(r.id, {
          id: r.id,
          lawName: r.lawName,
          lawNameEn: r.lawNameEn,
          jurisdictionCode: r.jurisdictionCode ?? "AE",
          lawNumber: r.lawNumber,
          lawType: r.lawType,
          articleNumber: r.articleNumber,
          title: r.title,
          content: r.content,
          status: r.status as LegalCorpusStatus,
          score: 0.6,
          sourceUrl: r.sourceUrl,
          effectiveFrom: r.effectiveFrom ? r.effectiveFrom.toISOString() : null,
          verified: metadataVerified(r.metadata),
        });
      }
    }
  } catch (e) {
    if (e instanceof LegalToolError) return errResult(e);
    return errResult(errDatabaseUnavailable(tool, "Text search failed", e));
  }

  // 3. Sort by score desc, cap at limit.
  const out = [...results.values()].sort((a, b) => b.score - a.score).slice(0, limit);
  if (out.length === 0) {
    return okResult([]);
  }
  return okResult(out);
}

// ---------------------------------------------------------------------------
// Tool 2: getProvision
// ---------------------------------------------------------------------------

export async function getProvision(
  lawName: string,
  articleNumber: string | null,
): Promise<Result<Provision | null>> {
  const tool = "get_uae_provision";
  if (!lawName || lawName.trim().length < 2) {
    return errResult(errInvalidInput(tool, "lawName is required."));
  }

  try {
    // Callers may identify the law by official number instead of name
    // ("law 33 of 2021", "قانون رقم 33 لسنة 2021", "33/2021"). Resolve that to
    // the stored Arabic law name first, then run the usual matching below.
    let effectiveLawName = lawName;
    const lawNumber = extractLawNumber(lawName);
    if (lawNumber) {
      const resolved = await resolveLawNameByNumber(lawNumber, tool);
      if (resolved) effectiveLawName = resolved;
    }

    // Try multiple article-number formats: bare ("32"), Arabic-prefixed
    // ("المادة 32"), English-prefixed ("Article 32"), and the parenthesised
    // bulk-export form ("Article (32)" / "المادة (32)"). The DB stores the
    // full form, but callers may pass either form.
    const candidates = articleCandidates(articleNumber);

    let row = null;
    if (articleNumber) {
      for (const candidate of candidates) {
        row = await withTimeout(
          prisma.legalCorpus.findFirst({
            where: {
              lawName: { equals: effectiveLawName, mode: "insensitive" },
              articleNumber: { equals: candidate, mode: "insensitive" },
            },
            orderBy: { updatedAt: "desc" },
          }),
          tool,
        );
        if (row) break;
      }
      // Last resort: contains search (handles "المادة 67 (نسخة 1996 الأصلية)")
      if (!row) {
        row = await withTimeout(
          prisma.legalCorpus.findFirst({
            where: {
              lawName: { equals: effectiveLawName, mode: "insensitive" },
              articleNumber: { contains: articleNumber, mode: "insensitive" },
            },
            orderBy: { updatedAt: "desc" },
          }),
          tool,
        );
      }
    } else {
      // No article number — return the first row with that lawName and NULL article
      row = await withTimeout(
        prisma.legalCorpus.findFirst({
          where: {
            lawName: { equals: effectiveLawName, mode: "insensitive" },
            articleNumber: null,
          },
          orderBy: { updatedAt: "desc" },
        }),
        tool,
      );
    }

    if (!row) {
      return okResult(null);
    }
    return okResult(rowToProvision(row));
  } catch (e) {
    if (e instanceof LegalToolError) return errResult(e);
    return errResult(errDatabaseUnavailable(tool, "Could not load provision", e));
  }
}

// ---------------------------------------------------------------------------
// Tool 3: validateCitation
// ---------------------------------------------------------------------------

export async function validateCitation(citation: string): Promise<Result<CitationValidation>> {
  const tool = "validate_uae_citation";
  if (!citation || citation.trim().length < 3) {
    return errResult(errInvalidInput(tool, "Citation string is required."));
  }

  let lawName: string | null;
  try {
    lawName = await resolveLawName(citation, tool);
    // Citations that name the law only by number ("المادة 32 من قانون رقم 8
    // لسنة 1996") contain no stored law name to substring-match — resolve
    // the official number instead of falling back to any law's article 32.
    if (!lawName) {
      const citationLawNumber = extractLawNumber(citation);
      if (citationLawNumber) {
        lawName = await resolveLawNameByNumber(citationLawNumber, tool);
      }
    }
  } catch (e) {
    if (e instanceof LegalToolError) return errResult(e);
    return errResult(errInternal(tool, "Citation parse failed", e));
  }
  const articleNumber = parseArticleNumber(citation);

  if (!lawName && !articleNumber) {
    return okResult({
      citation,
      exists: false,
      lawName: null,
      articleNumber: null,
      status: null,
      isCurrent: false,
      warnings: ["Could not parse law name or article number from the citation."],
      messageAr: "تعذّر التعرّف على القانون أو رقم المادة في الاستشهاد.",
      messageEn: "Could not identify the law or article number in the citation.",
      matchedProvision: null,
    });
  }

  try {
    // The article-number parser strips the "المادة" / "Article" prefix and
    // returns the bare number (e.g. "32"). But the DB stores the full form
    // (e.g. "المادة 32"). Try both forms — bare and prefixed — so the
    // lookup works regardless of how the citation was written.
    const articleCandidatesList = articleCandidates(articleNumber);

    let row = null;
    for (const candidate of articleCandidatesList) {
      row = await withTimeout(
        prisma.legalCorpus.findFirst({
          where: {
            ...(lawName ? { lawName: { equals: lawName, mode: "insensitive" } } : {}),
            articleNumber: { equals: candidate, mode: "insensitive" },
          },
          orderBy: { updatedAt: "desc" },
        }),
        tool,
      );
      if (row) break;
    }

    // If none of the candidates matched, try a "contains" search as a
    // last resort (e.g. for "المادة 67 (نسخة 1996 الأصلية)" we want to
    // match even though the bare number is "67").
    if (!row && articleNumber) {
      row = await withTimeout(
        prisma.legalCorpus.findFirst({
          where: {
            ...(lawName ? { lawName: { equals: lawName, mode: "insensitive" } } : {}),
            articleNumber: { contains: articleNumber, mode: "insensitive" },
          },
          orderBy: { updatedAt: "desc" },
        }),
        tool,
      );
    }

    if (!row) {
      return okResult({
        citation,
        exists: false,
        lawName,
        articleNumber,
        status: null,
        isCurrent: false,
        warnings: [
          "No matching provision was found in the local corpus. Verify the citation against official sources before relying on it.",
        ],
        messageAr: lawName
          ? `لم يُعثر على ${lawName} ${articleNumber ? `— ${articleNumber}` : ""} في القاعدة المحلية. تحقّق من المصدر الرسمي.`
          : "لم يُعثر على نص مطابق في القاعدة المحلية.",
        messageEn: lawName
          ? `${lawName}${articleNumber ? ` ${articleNumber}` : ""} was not found in the local corpus. Verify against the official source.`
          : "No matching provision was found in the local corpus.",
        matchedProvision: null,
      });
    }

    const provision = rowToProvision(row);
    const warnings = statusWarnings(provision);
    // "Current" requires confirmation: in_force + effective date recorded +
    // not flagged unverified. Bare in_force defaults (bulk rows) are found,
    // but not confirmed current — see warnings.
    const isCurrent = isCurrencyConfirmed(provision);
    const unconfirmedInForce = provision.status === "in_force" && !isCurrent;

    const arMsg = isCurrent
      ? `الاستشهاد صحيح: ${provision.lawName} ${provision.articleNumber ?? ""} نافذ المفعول.`
      : unconfirmedInForce
        ? `وُجد النص في القاعدة المحلية لكن نفاذه غير مؤكد: ${provision.lawName} ${provision.articleNumber ?? ""}. تحقّق من المصدر الرسمي.`
        : `تنبيه: ${provision.lawName} ${provision.articleNumber ?? ""} — ${statusLabelAr(provision.status)}.`;
    const enMsg = isCurrent
      ? `Citation valid: ${provision.lawName} ${provision.articleNumber ?? ""} is in force.`
      : unconfirmedInForce
        ? `Found in the local corpus, but currency is unconfirmed: ${provision.lawName} ${provision.articleNumber ?? ""}. Verify against the official source.`
        : `Warning: ${provision.lawName} ${provision.articleNumber ?? ""} — ${statusLabelEn(provision.status)}.`;

    return okResult({
      citation,
      exists: true,
      lawName: provision.lawName,
      articleNumber: provision.articleNumber,
      status: provision.status,
      isCurrent,
      warnings,
      messageAr: arMsg,
      messageEn: enMsg,
      matchedProvision: provision,
    });
  } catch (e) {
    if (e instanceof LegalToolError) return errResult(e);
    return errResult(errDatabaseUnavailable(tool, "Could not validate citation", e));
  }
}

// statusLabelAr / statusLabelEn / statusWarnings are imported from ./pure
// (pure, no DB access — see pure.ts)

// ---------------------------------------------------------------------------
// Tool 4: checkCurrency
// ---------------------------------------------------------------------------

export async function checkCurrency(
  lawName: string,
  articleNumber: string | null,
): Promise<Result<CurrencyReport>> {
  const tool = "check_uae_law_currency";
  if (!lawName || lawName.trim().length < 2) {
    return errResult(errInvalidInput(tool, "lawName is required."));
  }

  const provRes = await getProvision(lawName, articleNumber);
  if (!provRes.ok) return errResult(provRes.error);
  if (!provRes.value) {
    return okResult({
      lawName,
      articleNumber,
      status: "in_force",
      isCurrent: false,
      amendedBy: null,
      supersededBy: null,
      effectiveFrom: null,
      effectiveTo: null,
      lastCheckedAt: null,
      warnings: ["Provision not found in the local corpus."],
      messageAr: `لم يُعثر على ${lawName} ${articleNumber ?? ""} في القاعدة المحلية.`,
      messageEn: `${lawName} ${articleNumber ?? ""} was not found in the local corpus.`,
    });
  }

  const p = provRes.value;
  const warnings = statusWarnings(p);
  const isCurrent = isCurrencyConfirmed(p);
  const unconfirmedInForce = p.status === "in_force" && !isCurrent;

  return okResult({
    lawName: p.lawName,
    articleNumber: p.articleNumber,
    status: p.status,
    isCurrent,
    amendedBy: p.amendedBy,
    supersededBy: p.supersededBy,
    effectiveFrom: p.effectiveFrom,
    effectiveTo: p.effectiveTo,
    lastCheckedAt: p.lastCheckedAt,
    warnings,
    messageAr: isCurrent
      ? `${p.lawName} ${p.articleNumber ?? ""} نافذ المفعول.` + (p.lastCheckedAt ? ` آخر تحقق: ${p.lastCheckedAt.slice(0, 10)}.` : "")
      : unconfirmedInForce
        ? `${p.lawName} ${p.articleNumber ?? ""} وُجد في القاعدة المحلية لكن نفاذه غير مؤكد — تحقّق من المصدر الرسمي.`
        : `تنبيه: ${p.lawName} ${p.articleNumber ?? ""} — ${statusLabelAr(p.status)}.` + (p.amendedBy ? ` (${p.amendedBy})` : ""),
    messageEn: isCurrent
      ? `${p.lawName} ${p.articleNumber ?? ""} is in force.` + (p.lastCheckedAt ? ` Last checked: ${p.lastCheckedAt.slice(0, 10)}.` : "")
      : unconfirmedInForce
        ? `${p.lawName} ${p.articleNumber ?? ""} is in the local corpus, but its currency is unconfirmed — verify against the official source.`
        : `Warning: ${p.lawName} ${p.articleNumber ?? ""} — ${statusLabelEn(p.status)}.` + (p.amendedBy ? ` (${p.amendedBy})` : ""),
  });
}

// ---------------------------------------------------------------------------
// Tool 5: buildLegalStance
// ---------------------------------------------------------------------------

/**
 * Compose a grounded legal stance for a user question.
 *
 * Flow:
 *   1. Search the local corpus (hybrid: vector + text).
 *   2. Take the top-K matches that are `in_force` (amended/repealed are
 *      down-ranked but kept as caveats).
 *   3. Validate each citation via `validateCitation`.
 *   4. Build the stance text + caveats + confidence.
 *
 * The stance text is intentionally short and clearly labeled as a research
 * aid, not legal advice. The disclaimer is in both Arabic and English.
 */
export async function buildLegalStance(
  question: string,
  opts: { limit?: number; jurisdiction?: string; jurisdictionCode?: string } = {},
): Promise<Result<LegalStance>> {
  const tool = "build_uae_legal_stance";
  if (!question || question.trim().length < 5) {
    return errResult(errInvalidInput(tool, "Question must be at least 5 characters."));
  }

  const jurisdiction = opts.jurisdictionCode ?? opts.jurisdiction;
  const searchRes = await searchLegislation(question, { limit: opts.limit ?? 5, jurisdiction });
  if (!searchRes.ok) return errResult(searchRes.error);
  const matches = searchRes.value;

  if (matches.length === 0) {
    return okResult({
      question,
      stanceAr: "تعذّر العثور على نص قانوني مطابق في القاعدة المحلية. يُنصح باستشارة محامٍ أو التحقق من المصادر الرسمية.",
      stanceEn: "No matching statutory text was found in the local corpus. Consult a lawyer or verify against official sources.",
      grounding: [],
      caveats: [
        "نتائج البحث فارغة — لا يمكن التحقق من السند القانوني تلقائياً.",
        "Empty search results — legal basis cannot be auto-verified.",
      ],
      confidence: "low",
    });
  }

  // Prefer confirmed-current provisions; demote but keep amended/repealed
  // as caveats. Unconfirmed in_force rows (no effective date / flagged
  // unverified) ground the stance but never raise confidence to "high".
  const confirmed = matches.filter((m) => isCurrencyConfirmed(m));
  const inForce = matches.filter((m) => m.status === "in_force");
  const notCurrent = matches.filter((m) => m.status !== "in_force");
  const primary = confirmed.length > 0 ? confirmed : inForce.length > 0 ? inForce : matches;

  const grounding = primary.slice(0, 3).map((m) => ({
    lawName: m.lawName,
    articleNumber: m.articleNumber,
    excerpt: m.content.slice(0, 280),
    status: m.status,
    sourceUrl: m.sourceUrl,
  }));

  const caveats: string[] = [
    "هذا السرد مساعدة بحثية فقط وليس رأياً قانونياً. تحقّق دائماً من المصادر الرسمية قبل الاعتماد.",
    "This stance is a research aid, not legal advice. Always verify against official sources before relying on it.",
  ];
  if (notCurrent.length > 0) {
    caveats.push(
      `تم استبعاد ${notCurrent.length} نتيجة لأنها ${notCurrent.map((m) => statusLabelAr(m.status)).join("، ")} — راجع التحديثات قبل الاعتماد.`,
      `${notCurrent.length} match(es) were excluded because they are ${notCurrent.map((m) => statusLabelEn(m.status)).join(", ")} — check for updates before relying.`,
    );
  }
  const unverifiedPrimary = primary.filter((m) => m.verified === false || !m.effectiveFrom);
  if (unverifiedPrimary.length > 0) {
    caveats.push(
      `${unverifiedPrimary.length} من النصوص المستند إليها غير موثقة مقابل النص الرسمي أو بلا تاريخ نفاذ مسجل — تحقق منها في المصدر الرسمي قبل الاعتماد.`,
      `${unverifiedPrimary.length} grounding provision(s) are unverified against the official text or have no recorded effective date — verify them at the official source before relying on this stance.`,
    );
  }

  // Confidence: high only with ≥2 confirmed-current matches; medium with
  // ≥1 confirmed (or ≥2 merely in_force); low otherwise.
  const confidence: "low" | "medium" | "high" =
    confirmed.length >= 2 ? "high" : confirmed.length >= 1 || inForce.length >= 2 ? "medium" : "low";

  const stanceAr = `بناءً على ${primary.length} نص قانوني مطابق في القاعدة المحلية: ` +
    grounding.map((g, i) => `(${i + 1}) ${g.lawName} ${g.articleNumber ?? ""}`).join("؛ ") +
    `. النصوص الأكثر صلة تشير إلى أن المسألة منظمّة بموجب هذه المواد، ويُنصح بمراجعة المحتوى الكامل لكل مادة قبل اتخاذ أي قرار.`;

  const stanceEn = `Based on ${primary.length} matching statutory text(s) in the local corpus: ` +
    grounding.map((g, i) => `(${i + 1}) ${g.lawName} ${g.articleNumber ?? ""}`).join("; ") +
    `. The most relevant provisions indicate the matter is regulated under these articles; review the full text of each before making any decision.`;

  return okResult({
    question,
    stanceAr,
    stanceEn,
    grounding,
    caveats,
    confidence,
  });
}

// ---------------------------------------------------------------------------
// Health / inventory helpers (used by the API route + migrate endpoint)
// ---------------------------------------------------------------------------

export interface CorpusHealth {
  server: string;
  status: "operational" | "degraded" | "unavailable";
  articleCount: number;
  statusBreakdown: Record<LegalCorpusStatus, number>;
  selfHosted: true;
  noExternalDependency: true;
  tools: string[];
  embeddingEnabled: boolean;
  lastCheckedAt: string;
}

export async function getCorpusHealth(): Promise<Result<CorpusHealth>> {
  const tool = "corpus_health";
  try {
    const [total, byStatus] = await Promise.all([
      withTimeout(prisma.legalCorpus.count(), tool),
      withTimeout(
        prisma.legalCorpus.groupBy({ by: ["status"], _count: { _all: true } }),
        tool,
      ),
    ]);

    const breakdown: Record<LegalCorpusStatus, number> = {
      in_force: 0,
      amended: 0,
      repealed: 0,
      superseded: 0,
    };
    for (const r of byStatus) {
      breakdown[r.status as LegalCorpusStatus] = r._count._all;
    }

    // Detect whether embeddings are configured (without actually calling Gemini).
    const embeddingEnabled = Boolean(process.env.GEMINI_API_KEY);

    return okResult({
      server: "uae-law-self-hosted",
      status: total > 0 ? "operational" : "degraded",
      articleCount: total,
      statusBreakdown: breakdown,
      selfHosted: true,
      noExternalDependency: true,
      tools: [
        "search_uae_legislation",
        "get_uae_provision",
        "validate_uae_citation",
        "check_uae_law_currency",
        "build_uae_legal_stance",
      ],
      embeddingEnabled,
      lastCheckedAt: new Date().toISOString(),
    });
  } catch (e) {
    return errResult(errDatabaseUnavailable(tool, "Could not load corpus health", e));
  }
}

export interface CorpusListItem {
  id: string;
  lawName: string;
  lawNameEn: string | null;
  lawType: string;
  articleNumber: string | null;
  title: string | null;
  status: LegalCorpusStatus;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  amendedBy: string | null;
  supersededBy: string | null;
  sourceUrl: string | null;
  lastCheckedAt: string | null;
  updatedAt: string;
}

export async function listCorpus(): Promise<Result<{ total: number; articles: CorpusListItem[] }>> {
  const tool = "corpus_list";
  try {
    const rows = await withTimeout(
      prisma.legalCorpus.findMany({
        orderBy: [{ lawName: "asc" }, { articleNumber: "asc" }],
        select: {
          id: true,
          lawName: true,
          lawNameEn: true,
          lawType: true,
          articleNumber: true,
          title: true,
          status: true,
          effectiveFrom: true,
          effectiveTo: true,
          amendedBy: true,
          supersededBy: true,
          sourceUrl: true,
          lastCheckedAt: true,
          updatedAt: true,
        },
      }),
      tool,
    );
    const articles = rows.map((r) => ({
      ...r,
      status: r.status as LegalCorpusStatus,
      effectiveFrom: r.effectiveFrom ? r.effectiveFrom.toISOString() : null,
      effectiveTo: r.effectiveTo ? r.effectiveTo.toISOString() : null,
      lastCheckedAt: r.lastCheckedAt ? r.lastCheckedAt.toISOString() : null,
      updatedAt: r.updatedAt.toISOString(),
    }));
    return okResult({ total: articles.length, articles });
  } catch (e) {
    return errResult(errDatabaseUnavailable(tool, "Could not list corpus", e));
  }
}

export interface ExistsReport {
  law: string;
  article: string | null;
  exists: boolean;
  status: LegalCorpusStatus | null;
  amended: boolean;
  repealed: boolean;
  superseded: boolean;
  message: string;
  messageAr: string;
}

export async function checkExists(
  law: string,
  article: string | null,
): Promise<Result<ExistsReport>> {
  const tool = "corpus_exists";
  if (!law || law.trim().length < 2) {
    return errResult(errInvalidInput(tool, "law parameter is required."));
  }
  try {
    // Try multiple article-number formats: bare, Arabic/English-prefixed,
    // and the parenthesised bulk-export form ("Article (32)").
    const candidates = articleCandidates(article);

    let row = null;
    for (const candidate of candidates) {
      row = await withTimeout(
        prisma.legalCorpus.findFirst({
          where: {
            lawName: { equals: law, mode: "insensitive" },
            articleNumber: { equals: candidate, mode: "insensitive" },
          },
          orderBy: { updatedAt: "desc" },
          select: { id: true, status: true, articleNumber: true, lawName: true },
        }),
        tool,
      );
      if (row) break;
    }
    // Last resort: contains search
    if (!row && article) {
      row = await withTimeout(
        prisma.legalCorpus.findFirst({
          where: {
            lawName: { equals: law, mode: "insensitive" },
            articleNumber: { contains: article, mode: "insensitive" },
          },
          orderBy: { updatedAt: "desc" },
          select: { id: true, status: true, articleNumber: true, lawName: true },
        }),
        tool,
      );
    }

    if (!row) {
      return okResult({
        law,
        article,
        exists: false,
        status: null,
        amended: false,
        repealed: false,
        superseded: false,
        message: `No matching provision for ${law}${article ? ` ${article}` : ""} in the local corpus.`,
        messageAr: `لم يُعثر على ${law}${article ? ` ${article}` : ""} في القاعدة المحلية.`,
      });
    }
    const status = row.status as LegalCorpusStatus;
    return okResult({
      law: row.lawName,
      article: row.articleNumber,
      exists: true,
      status,
      amended: status === "amended",
      repealed: status === "repealed",
      superseded: status === "superseded",
      message: `Found: ${row.lawName} ${row.articleNumber ?? ""} — ${statusLabelEn(status)}.`,
      messageAr: `تم العثور على: ${row.lawName} ${row.articleNumber ?? ""} — ${statusLabelAr(status)}.`,
    });
  } catch (e) {
    return errResult(errDatabaseUnavailable(tool, "Could not check existence", e));
  }
}

// ---------------------------------------------------------------------------
// Migration detection — used by the public GET /api/mcp/migrate endpoint
// ---------------------------------------------------------------------------

export interface MigrationStatus {
  migrationNeeded: boolean;
  reasons: string[];
  columnsPresent: Record<string, boolean>;
  totalArticles: number;
  inForceArticles: number;
  withEmbeddings: number;
}

export async function detectMigrationStatus(): Promise<Result<MigrationStatus>> {
  const tool = "corpus_migration_detect";
  try {
    // Inspect actual DB columns (information_schema) — works regardless of
    // whether the Prisma client has been regenerated yet.
    const cols = await withTimeout(
      prisma.$queryRaw<Array<{ column_name: string }>>`
        SELECT column_name
          FROM information_schema.columns
         WHERE table_name = 'LegalCorpus'
      `,
      tool,
    );
    const colSet = new Set(cols.map((c) => c.column_name));
    const required = [
      "lawNameEn",
      "lawNumber",
      "status",
      "effectiveFrom",
      "effectiveTo",
      "amendedBy",
      "supersededBy",
      "sourceUrl",
      "lastCheckedAt",
    ];
    const columnsPresent: Record<string, boolean> = {};
    const missing: string[] = [];
    for (const c of required) {
      columnsPresent[c] = colSet.has(c);
      if (!colSet.has(c)) missing.push(c);
    }

    const total = await prisma.legalCorpus.count();
    const inForce = await prisma.legalCorpus.count({ where: { status: "in_force" } });
    const embedRows = await prisma.$queryRawUnsafe<Array<{ n: bigint }>>(
      `SELECT COUNT(*)::bigint as n FROM "LegalCorpus" WHERE embedding IS NOT NULL`,
    );
    const withEmbeddings = Number(embedRows[0]?.n ?? 0);

    const reasons: string[] = [];
    if (missing.length > 0) {
      reasons.push(`Missing columns: ${missing.join(", ")}`);
    }
    if (total === 0) {
      reasons.push("Corpus is empty — seed required.");
    }

    return okResult({
      migrationNeeded: reasons.length > 0,
      reasons,
      columnsPresent,
      totalArticles: total,
      inForceArticles: inForce,
      withEmbeddings,
    });
  } catch (e) {
    return errResult(errDatabaseUnavailable(tool, "Could not detect migration status", e));
  }
}
