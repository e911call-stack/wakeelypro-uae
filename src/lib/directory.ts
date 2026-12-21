/**
 * Neutral lawyer-directory rules (UAE attorney-directory compliance).
 *
 * The directory is a free, neutral list of licensed lawyers verified by Bar
 * membership number. It MUST NOT rank, rate, feature or recommend anyone.
 *
 *  - Default order is alphabetical by name — identical for every lawyer.
 *  - Only filters are offered: city, specialty, language.
 *  - Subscription status (`subscriptionTier`), `isFeatured`, `rating`,
 *    `totalReviews` and reputation data are never selected by directory
 *    queries (see DIRECTORY_SELECT) and never used in a `where`/`orderBy`.
 *  - Profile text is validated so promotional claims cannot be saved.
 */
import type { Prisma } from "@prisma/client";

/** The only fields a directory query may read. Do NOT add rating/subscription fields. */
export const DIRECTORY_SELECT = {
  id: true,
  barNumber: true,
  specialties: true,
  cities: true,
  languages: true,
  verified: true,
  user: { select: { name: true } },
} satisfies Prisma.LawyerProfileSelect;

/** Same order for everyone: alphabetical by name, Bar number as stable tiebreak. */
export const DIRECTORY_ORDER_BY: Prisma.LawyerProfileOrderByWithRelationInput[] = [
  { user: { name: "asc" } },
  { barNumber: "asc" },
];

export interface DirectoryFilters {
  spec?: string[];
  city?: string[];
  language?: string[];
  /** Free-text search over name and Bar number only. */
  q?: string;
}

/** Builds the `where` clause. Contains filters only — never rating/subscription/activity. */
export function buildDirectoryWhere(f: DirectoryFilters): Prisma.LawyerProfileWhereInput {
  const where: Prisma.LawyerProfileWhereInput = { verified: true };
  if (f.spec?.length) where.specialties = { hasSome: f.spec };
  if (f.city?.length) where.cities = { hasSome: f.city };
  if (f.language?.length) {
    where.languages = { hasSome: f.language.filter((l): l is "ar" | "en" => l === "ar" || l === "en") };
  }
  if (f.q) {
    where.OR = [
      { user: { name: { contains: f.q, mode: "insensitive" } } },
      { barNumber: { contains: f.q, mode: "insensitive" } },
    ];
  }
  return where;
}

/* ------------------------------------------------------------------ */
/* Profile-field validator: blocks promotional phrases                  */
/* ------------------------------------------------------------------ */

/** Arabic + English promotional / success / guarantee / free-consultation phrases. */
export const PROMOTIONAL_PATTERNS: RegExp[] = [
  // English
  /\b(best|top|leading|premier|number\s*one|#1|no\.?\s*1|trusted|recommended|award[- ]winning|expert|experienced|specialist\s+in\s+winning)\b/i,
  /\bfree\s+(consultation|consult|advice|assessment|review|initial)\b/i,
  /\b(guarantee[sd]?|guaranteed\s+results?|100\s*%|win\s+rate|success\s+rate|cases?\s+won|won\s+\d+|proven\s+track)\b/i,
  /\b(call\s+now|contact\s+us\s+now|hire\s+me|get\s+a\s+lawyer|book\s+now|limited\s+offer|discount)\b/i,
  // Arabic
  /(أفضل|افضل|الأفضل|الافضل|أشهر|رائد|الرائد|موثوق|موثّق|نوصي|موصى\s*به|متميز)/,
  /(استشارة|استشارات)\s*(مجانية|مجاناً|مجانا)/,
  /(ضمان|نضمن|مضمون|مضمونة|نسبة\s*نجاح|قضايا\s*ناجحة|قضية\s*ناجحة|كسبت|ربحت)/,
  /(اتصل\s*الآن|اتصل\s*الان|احجز\s*الآن|احجز\s*الان|عرض\s*خاص|خصم)/,
];

export interface PromoViolation {
  field: string;
  pattern: string;
  match: string;
}

/**
 * Returns every promotional phrase found in the given profile fields.
 * An empty array means the text is acceptable.
 */
export function findPromotionalPhrases(fields: Record<string, unknown>): PromoViolation[] {
  const out: PromoViolation[] = [];
  const visit = (field: string, v: unknown) => {
    if (typeof v === "string") {
      for (const re of PROMOTIONAL_PATTERNS) {
        const m = re.exec(v);
        if (m) out.push({ field, pattern: re.source.slice(0, 60), match: m[0] });
      }
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => visit(`${field}[${i}]`, x));
    } else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) visit(`${field}.${k}`, x);
    }
  };
  for (const [k, v] of Object.entries(fields)) visit(k, v);
  return out;
}

/** Throws a typed error listing violations; use in profile-save routes. */
export class PromotionalContentError extends Error {
  readonly violations: PromoViolation[];
  constructor(violations: PromoViolation[]) {
    super(`Promotional content is not allowed in directory profiles: ${violations.map((v) => `${v.field}="${v.match}"`).join(", ")}`);
    this.name = "PromotionalContentError";
    this.violations = violations;
  }
}

export function assertNoPromotionalContent(fields: Record<string, unknown>): void {
  const v = findPromotionalPhrases(fields);
  if (v.length) throw new PromotionalContentError(v);
}
