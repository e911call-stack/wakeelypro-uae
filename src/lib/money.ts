// Canonical AED money scaling — single source of truth for converting
// between dirhams and the integer unit stored in the database.
//
// WHY THIS EXISTS: Payment.amount must use ONE scale everywhere. The UAE
// dirham has 2 decimal places, so the canonical scale is fils (×100):
// 1 AED = 100 fils. Every writer uses toFils(); every reader divides by
// AED_FILS via the format helpers below. Never store floats for money.
//
// SAFE TO IMPORT FROM CLIENT COMPONENTS — no server-only imports here.

/** Integer unit: 1 AED = 100 fils. */
export const AED_FILS = 100;

/** AED (float) → fils (integer). Rounds to the nearest fils. */
export function toFils(aed: number): number {
  return Math.round(aed * AED_FILS);
}

/** fils (integer) → AED (float). Prefer formatAedFromFils for display. */
export function fromFils(fils: number): number {
  return fils / AED_FILS;
}

/** fils (integer) → display string, e.g. 30000 → "300" or 2999 → "29.99". */
export function formatAedFromFils(
  fils: number,
  opts?: { locale?: string; minimumFractionDigits?: number },
): string {
  return fromFils(fils).toLocaleString(opts?.locale ?? "en-US", {
    minimumFractionDigits: opts?.minimumFractionDigits ?? 0,
    maximumFractionDigits: 2,
  });
}

/**
 * fils (integer) → "300 AED" / "درهم 300" style display string.
 * Display helper kept alongside the canonical formatter.
 */
export function formatAed(
  fils: number,
  opts?: { locale?: string; arabic?: boolean },
): string {
  const n = formatAedFromFils(fils, { locale: opts?.locale });
  return opts?.arabic ? `${n} درهم` : `${n} AED`;
}
