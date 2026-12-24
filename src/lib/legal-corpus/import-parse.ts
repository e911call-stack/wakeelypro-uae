/**
 * Pure parsing + validation for bulk LegalCorpus imports (CSV / JSON).
 *
 * Deliberately free of `import "server-only"`, Prisma and Gemini imports so
 * the same parser can be reused by:
 *   - the admin API route (`src/app/api/admin/law/import/route.ts`)
 *   - the CLI script (`scripts/import-laws.ts`, run via tsx — server-only
 *     modules throw outside Next.js, see scripts/ingest-laws.ts)
 *   - unit tests
 *
 * Input columns (exact names, case-insensitive):
 *   lawName (Arabic, required), lawNameEn, lawNumber (optional official
 *   "number/year", e.g. 33/2021 — normalised via extractLawNumber),
 *   lawType (required), articleNumber (required — it is half of the upsert
 *   key), title, content (required),
 *   status (in_force|amended|repealed|superseded, defaults to in_force),
 *   effectiveFrom, amendedBy, supersededBy, sourceUrl,
 *   jurisdictionCode (AE|AE-DU|AE-AZ|… — stamped on every row; falls back
 *   to the import's defaultJurisdictionCode, then "AE"),
 *   verified (true|false — human-verification flag stored in metadata;
 *   empty = unknown).
 *
 * Duplicate (lawName, articleNumber) keys inside one file (common in
 * gazette exports, where numbering restarts per instrument) are NOT
 * dropped: later rows get a deterministic " #2"/" #3" article suffix and
 * a warning, so every row stays importable and re-imports are stable.
 *
 * This module contains no legal text and loads nothing by itself; it only
 * turns a file the operator provides into validated rows (or row errors).
 */

import { LAW_TYPES, CORPUS_STATUSES, JURISDICTION_CODES, isJurisdictionCode } from "../admin/legal-corpus-shared";
import type { LegalCorpusStatus, LawType } from "./types";
import { extractLawNumber } from "./law-number";

export type CorpusImportFormat = "csv" | "json";

/**
 * Safety caps for a single import file. Split larger corpora across files.
 * Row cap raised 10k → 25k so the committed federal export (12,566 rows)
 * imports in one CLI run; the admin HTTP route additionally caps the
 * request body at 20M chars, so very large files should go through the CLI.
 */
export const MAX_IMPORT_ROWS = 25_000;
export const MAX_IMPORT_CHARS = 20_000_000;

/** Content bounds: a stub must not slip in, and one row must stay embeddable. */
export const MIN_CONTENT_CHARS = 10;
export const MAX_CONTENT_CHARS = 50_000;

const MAX_LAW_NAME_CHARS = 500;
const MAX_ARTICLE_NUMBER_CHARS = 100;
const MAX_TITLE_CHARS = 500;
const MAX_REFERENCE_CHARS = 500; // amendedBy / supersededBy
const MAX_SOURCE_URL_CHARS = 2_000;

export const IMPORT_COLUMNS = [
  "lawName",
  "lawNameEn",
  "lawNumber",
  "lawType",
  "articleNumber",
  "title",
  "content",
  "status",
  "effectiveFrom",
  "amendedBy",
  "supersededBy",
  "sourceUrl",
  "jurisdictionCode",
  "verified",
] as const;

export type CorpusImportColumn = (typeof IMPORT_COLUMNS)[number];

const REQUIRED_COLUMNS: CorpusImportColumn[] = ["lawName", "lawType", "articleNumber", "content"];

export interface CorpusImportRowData {
  lawName: string;
  lawNameEn: string | null;
  /** Official law number in canonical "number/year" form, or null. */
  lawNumber: string | null;
  lawType: LawType;
  articleNumber: string;
  title: string | null;
  content: string;
  status: LegalCorpusStatus;
  effectiveFrom: Date | null;
  amendedBy: string | null;
  supersededBy: string | null;
  sourceUrl: string | null;
  /** Jurisdiction stamped on the row (AE federal, AE-DU Dubai, AE-AZ Abu Dhabi, …). */
  jurisdictionCode: string;
  /** Human-verification flag (metadata.verified); null = unknown/not recorded. */
  verified: boolean | null;
}

/** One input row: either validated `data` (errors empty) or errors explaining why not. */
export interface CorpusImportParsedRow {
  /** 1-based data row number (first data row after the header / first JSON item). */
  row: number;
  data: CorpusImportRowData | null;
  errors: string[];
  /** Non-fatal notes (e.g. duplicate-key disambiguation); row still imports. */
  warnings?: string[];
}

export interface ParseCorpusImportResult {
  format: CorpusImportFormat;
  rows: CorpusImportParsedRow[];
  /** Fatal, file-level problems (unparseable, missing required columns, too large…). */
  fileErrors: string[];
}

export interface ParseCorpusImportOptions {
  maxRows?: number;
  maxChars?: number;
  /** Jurisdiction stamped on rows that carry no jurisdictionCode column/value. */
  defaultJurisdictionCode?: string;
}

/** Normalized identity of a provision for upsert/dedup: (lawName, articleNumber). */
export function corpusImportKey(data: Pick<CorpusImportRowData, "lawName" | "articleNumber">): string {
  return `${data.lawName.trim().toLowerCase()}|${data.articleNumber.trim().toLowerCase()}`;
}

export function detectCorpusImportFormat(text: string, hint?: string | null): CorpusImportFormat {
  const h = (hint ?? "").trim().toLowerCase();
  if (h === "json" || h === "application/json" || h.endsWith(".json")) return "json";
  if (h === "csv" || h === "text/csv" || h.endsWith(".csv")) return "csv";
  const trimmed = text.replace(/^\uFEFF/, "").trimStart();
  return trimmed.startsWith("[") || trimmed.startsWith("{") ? "json" : "csv";
}

// ---------------------------------------------------------------------------
// CSV parsing (RFC-4180-ish: quoted fields, "" escapes, CRLF/LF, BOM)
// ---------------------------------------------------------------------------

export function parseCsvRecords(text: string): { records: string[][]; error: string | null } {
  const src = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false; // distinguishes a record of one empty field at EOF

  const pushField = () => {
    record.push(field);
    field = "";
    fieldStarted = false;
  };
  const pushRecord = () => {
    pushField();
    records.push(record);
    record = [];
  };

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && field === "" && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
    } else if (ch === ",") {
      pushField();
    } else if (ch === "\n") {
      pushRecord();
    } else if (ch === "\r") {
      if (src[i + 1] === "\n") i++;
      pushRecord();
    } else {
      field += ch;
      fieldStarted = true;
    }
  }
  if (inQuotes) return { records, error: "unterminated quoted field in CSV" };
  // Final record without a trailing newline.
  if (fieldStarted || field !== "" || record.length > 0) pushRecord();
  return { records, error: null };
}

function headerIndex(headers: string[]): Map<CorpusImportColumn, number> {
  const map = new Map<CorpusImportColumn, number>();
  headers.forEach((h, idx) => {
    const norm = h.trim().toLowerCase();
    for (const col of IMPORT_COLUMNS) {
      if (col.toLowerCase() === norm) map.set(col, idx);
    }
  });
  return map;
}

function parseCsv(text: string, maxRows: number, defaultJurisdictionCode?: string): ParseCorpusImportResult {
  const { records, error } = parseCsvRecords(text);
  if (error) return { format: "csv", rows: [], fileErrors: [error] };
  if (records.length === 0) return { format: "csv", rows: [], fileErrors: ["CSV file is empty"] };

  const colIdx = headerIndex(records[0]);
  const missing = REQUIRED_COLUMNS.filter((c) => !colIdx.has(c));
  if (missing.length > 0) {
    return {
      format: "csv",
      rows: [],
      fileErrors: [`missing required column(s): ${missing.join(", ")}`],
    };
  }

  const dataRecords = records.slice(1);
  const fileErrors: string[] = [];
  if (dataRecords.length > maxRows) {
    fileErrors.push(`too many rows: ${dataRecords.length} (maximum ${maxRows} per file — split the file)`);
    return { format: "csv", rows: [], fileErrors };
  }

  const rows: CorpusImportParsedRow[] = [];
  dataRecords.forEach((rec) => {
    // Skip blank lines (e.g. a trailing newline at EOF).
    if (rec.every((f) => f.trim() === "")) return;
    const raw: Record<string, unknown> = {};
    for (const col of IMPORT_COLUMNS) {
      const idx = colIdx.get(col);
      raw[col] = idx === undefined ? undefined : rec[idx] ?? "";
    }
    rows.push(validateCorpusImportRow(raw, rows.length + 1, { defaultJurisdictionCode }));
  });
  return { format: "csv", rows, fileErrors };
}

// ---------------------------------------------------------------------------
// JSON parsing
// ---------------------------------------------------------------------------

function parseJson(text: string, maxRows: number, defaultJurisdictionCode?: string): ParseCorpusImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    return {
      format: "json",
      rows: [],
      fileErrors: [`invalid JSON: ${e instanceof Error ? e.message : String(e)}`],
    };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    for (const key of ["rows", "articles", "data", "corpus"]) {
      if (Array.isArray(obj[key])) {
        items = obj[key] as unknown[];
        break;
      }
    }
  }
  if (!items) {
    return {
      format: "json",
      rows: [],
      fileErrors: ["JSON must be an array of row objects (or an object with a rows/articles array)"],
    };
  }
  if (items.length > maxRows) {
    return {
      format: "json",
      rows: [],
      fileErrors: [`too many rows: ${items.length} (maximum ${maxRows} per file — split the file)`],
    };
  }

  const rows = items.map((item, i) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { row: i + 1, data: null, errors: ["row must be an object"] };
    }
    return validateCorpusImportRow(item as Record<string, unknown>, i + 1, { defaultJurisdictionCode });
  });
  return { format: "json", rows, fileErrors: [] };
}

// ---------------------------------------------------------------------------
// Row validation / normalisation
// ---------------------------------------------------------------------------

function fieldText(raw: Record<string, unknown>, col: CorpusImportColumn, errors: string[]): string {
  const v = raw[col];
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  errors.push(`${col}: must be text`);
  return "";
}

function parseImportDate(value: string): Date | null | "invalid" {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!m) return "invalid";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return "invalid";
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) {
    return "invalid"; // e.g. 2024-02-31 would roll over — reject instead
  }
  const t = Date.parse(value);
  return Number.isNaN(t) ? "invalid" : new Date(t);
}

/** Validate + normalise one raw row. Exported for tests and reuse. */
export function validateCorpusImportRow(
  raw: Record<string, unknown>,
  row: number,
  opts: { defaultJurisdictionCode?: string } = {},
): CorpusImportParsedRow {
  const errors: string[] = [];

  const lawName = fieldText(raw, "lawName", errors);
  if (!lawName) errors.push("lawName: required");
  else if (lawName.length < 2) errors.push("lawName: must be at least 2 characters");
  else if (lawName.length > MAX_LAW_NAME_CHARS) errors.push(`lawName: must be at most ${MAX_LAW_NAME_CHARS} characters`);

  const lawNameEnRaw = fieldText(raw, "lawNameEn", errors);
  if (lawNameEnRaw.length > MAX_LAW_NAME_CHARS) errors.push(`lawNameEn: must be at most ${MAX_LAW_NAME_CHARS} characters`);

  const lawNumberRaw = fieldText(raw, "lawNumber", errors);
  let lawNumber: string | null = null;
  if (lawNumberRaw) {
    const extracted = extractLawNumber(lawNumberRaw);
    if (!extracted) errors.push("lawNumber: must be in number/year form (e.g. 33/2021)");
    else lawNumber = extracted;
  }

  const lawTypeRaw = fieldText(raw, "lawType", errors).toLowerCase();
  let lawType: LawType | null = null;
  if (!lawTypeRaw) errors.push("lawType: required");
  else if (!(LAW_TYPES as readonly string[]).includes(lawTypeRaw)) {
    errors.push(`lawType: must be one of ${LAW_TYPES.join(", ")}`);
  } else {
    lawType = lawTypeRaw as LawType;
  }

  const articleNumber = fieldText(raw, "articleNumber", errors);
  if (!articleNumber) errors.push("articleNumber: required (it is part of the upsert key)");
  else if (articleNumber.length > MAX_ARTICLE_NUMBER_CHARS) {
    errors.push(`articleNumber: must be at most ${MAX_ARTICLE_NUMBER_CHARS} characters`);
  }

  const titleRaw = fieldText(raw, "title", errors);
  if (titleRaw.length > MAX_TITLE_CHARS) errors.push(`title: must be at most ${MAX_TITLE_CHARS} characters`);

  const content = fieldText(raw, "content", errors);
  if (!content) errors.push("content: required");
  else if (content.length < MIN_CONTENT_CHARS) errors.push(`content: must be at least ${MIN_CONTENT_CHARS} characters`);
  else if (content.length > MAX_CONTENT_CHARS) errors.push(`content: must be at most ${MAX_CONTENT_CHARS} characters`);

  const statusRaw = fieldText(raw, "status", errors).toLowerCase();
  let status: LegalCorpusStatus = "in_force";
  if (statusRaw) {
    if (!(CORPUS_STATUSES as readonly string[]).includes(statusRaw)) {
      errors.push(`status: must be one of ${CORPUS_STATUSES.join(", ")}`);
    } else {
      status = statusRaw as LegalCorpusStatus;
    }
  }

  const effectiveRaw = fieldText(raw, "effectiveFrom", errors);
  let effectiveFrom: Date | null = null;
  if (effectiveRaw) {
    const parsed = parseImportDate(effectiveRaw);
    if (parsed === "invalid") errors.push("effectiveFrom: must be a valid date (YYYY-MM-DD or ISO datetime)");
    else effectiveFrom = parsed;
  }

  const amendedByRaw = fieldText(raw, "amendedBy", errors);
  if (amendedByRaw.length > MAX_REFERENCE_CHARS) errors.push(`amendedBy: must be at most ${MAX_REFERENCE_CHARS} characters`);
  const supersededByRaw = fieldText(raw, "supersededBy", errors);
  if (supersededByRaw.length > MAX_REFERENCE_CHARS) errors.push(`supersededBy: must be at most ${MAX_REFERENCE_CHARS} characters`);

  const sourceUrlRaw = fieldText(raw, "sourceUrl", errors);
  let sourceUrl: string | null = null;
  if (sourceUrlRaw) {
    if (sourceUrlRaw.length > MAX_SOURCE_URL_CHARS) {
      errors.push(`sourceUrl: must be at most ${MAX_SOURCE_URL_CHARS} characters`);
    } else {
      try {
        const u = new URL(sourceUrlRaw);
        if (u.protocol !== "http:" && u.protocol !== "https:") errors.push("sourceUrl: must be an http(s) URL");
        else sourceUrl = sourceUrlRaw;
      } catch {
        errors.push("sourceUrl: must be a valid URL");
      }
    }
  }

  const jurisdictionRaw = fieldText(raw, "jurisdictionCode", errors).toUpperCase();
  let jurisdictionCode: string = "AE";
  const requestedJurisdiction = jurisdictionRaw || (opts.defaultJurisdictionCode ?? "").trim().toUpperCase();
  if (requestedJurisdiction) {
    if (!isJurisdictionCode(requestedJurisdiction)) {
      errors.push(`jurisdictionCode: must be one of ${JURISDICTION_CODES.join(", ")}`);
    } else {
      jurisdictionCode = requestedJurisdiction;
    }
  }

  let verified: boolean | null = null;
  const verifiedRaw: unknown = raw.verified;
  if (typeof verifiedRaw === "boolean") {
    verified = verifiedRaw;
  } else if (typeof verifiedRaw === "string") {
    const v = verifiedRaw.trim().toLowerCase();
    if (v === "true" || v === "1" || v === "yes") verified = true;
    else if (v === "false" || v === "0" || v === "no") verified = false;
    else if (v !== "") errors.push("verified: must be true or false");
  } else if (typeof verifiedRaw === "number" && Number.isFinite(verifiedRaw)) {
    if (verifiedRaw === 1) verified = true;
    else if (verifiedRaw === 0) verified = false;
    else errors.push("verified: must be true or false");
  } else if (verifiedRaw !== undefined && verifiedRaw !== null) {
    errors.push("verified: must be true or false");
  }

  if (errors.length > 0 || !lawType) {
    return { row, data: null, errors };
  }

  return {
    row,
    data: {
      lawName,
      lawNameEn: lawNameEnRaw || null,
      lawNumber,
      lawType,
      articleNumber,
      title: titleRaw || null,
      content,
      status,
      effectiveFrom,
      amendedBy: amendedByRaw || null,
      supersededBy: supersededByRaw || null,
      sourceUrl,
      jurisdictionCode,
      verified,
    },
    errors: [],
  };
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function parseCorpusImport(
  text: string,
  formatHint?: string | null,
  opts: ParseCorpusImportOptions = {},
): ParseCorpusImportResult {
  const maxRows = opts.maxRows ?? MAX_IMPORT_ROWS;
  const maxChars = opts.maxChars ?? MAX_IMPORT_CHARS;
  const format = detectCorpusImportFormat(text, formatHint);

  if (!text || !text.trim()) {
    return { format, rows: [], fileErrors: ["file is empty"] };
  }
  if (text.length > maxChars) {
    return {
      format,
      rows: [],
      fileErrors: [`file is too large: ${text.length} characters (maximum ${maxChars} — split the file)`],
    };
  }

  const defaultJurisdictionCode = (opts.defaultJurisdictionCode ?? "").trim().toUpperCase() || undefined;
  if (defaultJurisdictionCode && !isJurisdictionCode(defaultJurisdictionCode)) {
    return {
      format,
      rows: [],
      fileErrors: [`jurisdictionCode: must be one of ${JURISDICTION_CODES.join(", ")}`],
    };
  }

  const result =
    format === "json"
      ? parseJson(text, maxRows, defaultJurisdictionCode)
      : parseCsv(text, maxRows, defaultJurisdictionCode);
  if (result.fileErrors.length > 0) return result;

  // Duplicate (lawName, articleNumber) keys inside one file (gazette
  // exports restart numbering per instrument): keep every row by giving
  // later occurrences a deterministic " #2"/" #3" suffix + a warning.
  // First occurrence keeps the canonical key; suffixed keys are unique
  // and stable across re-imports of the same file.
  const firstRowByKey = new Map<string, number>();
  const countByKey = new Map<string, number>();
  const usedKeys = new Set<string>();
  for (const r of result.rows) {
    if (!r.data) continue;
    const key = corpusImportKey(r.data);
    if (!usedKeys.has(key)) {
      usedKeys.add(key);
      firstRowByKey.set(key, r.row);
      countByKey.set(key, 1);
      continue;
    }
    let n = (countByKey.get(key) ?? 1) + 1;
    let candidate = `${r.data.articleNumber} #${n}`;
    while (usedKeys.has(corpusImportKey({ lawName: r.data.lawName, articleNumber: candidate }))) {
      n += 1;
      candidate = `${r.data.articleNumber} #${n}`;
    }
    if (candidate.length > MAX_ARTICLE_NUMBER_CHARS) {
      r.errors.push(
        `duplicate (lawName, articleNumber) — first defined at row ${firstRowByKey.get(key)}; cannot disambiguate within ${MAX_ARTICLE_NUMBER_CHARS} characters`,
      );
      continue;
    }
    countByKey.set(key, n);
    r.data = { ...r.data, articleNumber: candidate };
    usedKeys.add(corpusImportKey(r.data));
    (r.warnings ??= []).push(
      `duplicate (lawName, articleNumber) — first defined at row ${firstRowByKey.get(key)}; disambiguated as "${candidate}"`,
    );
  }
  return result;
}
