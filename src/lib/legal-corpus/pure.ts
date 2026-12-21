/**
 * Pure helpers for the self-hosted UAE law tool layer.
 *
 * This file is deliberately free of `import "server-only"` and of any DB /
 * Gemini imports — it contains only pure functions that can be unit-tested
 * in isolation without a running server.
 */

/**
 * Pull the article number out of an Arabic or English citation string.
 * Returns the bare number / code (e.g. "32", "67", "47 (تسوية ودية)") or null.
 *
 * Handles:
 *   - Arabic:  "المادة 32" / "المادة (32)" / "المادة 32 من قانون..."
 *   - English: "Article 32" / "Art. 32" / "§ 32"
 *   - Bare numbers in any string.
 */
export function parseArticleNumber(citation: string): string | null {
  if (!citation) return null;
  // Arabic: "المادة 32" / "المادة (32)" / "المادة 32 من..."
  const ar = citation.match(/المادة\s*\(?\s*(\d+[^\s()]*|\S+?)\s*\)?(?:\s+(?:من|في|منها))?\b/);
  if (ar) return ar[1].replace(/[()]/g, "").trim();
  // English: "Article 32" / "Art. 32" / "§ 32"
  const en = citation.match(/(?:Article|Art\.?|§)\s*#?\s*([0-9A-Za-z\-]+)\b/i);
  if (en) return en[1].trim();
  // Bare number
  const bare = citation.match(/\b(\d{1,4})\b/);
  if (bare) return bare[1];
  return null;
}

/** Human-readable status label in Arabic (RTL). */
export function statusLabelAr(s: "in_force" | "amended" | "repealed" | "superseded"): string {
  switch (s) {
    case "in_force": return "نافذ المفعول";
    case "amended": return "تم تعديله";
    case "repealed": return "ملغى";
    case "superseded": return "تم استبداله";
  }
}

/** Human-readable status label in English. */
export function statusLabelEn(s: "in_force" | "amended" | "repealed" | "superseded"): string {
  switch (s) {
    case "in_force": return "in force";
    case "amended": return "amended";
    case "repealed": return "repealed";
    case "superseded": return "superseded";
  }
}

/** Build the warnings array for a non-in_force provision. Pure / testable. */
export function statusWarnings(p: {
  status: "in_force" | "amended" | "repealed" | "superseded";
  amendedBy: string | null;
  supersededBy: string | null;
  effectiveTo: string | null;
}): string[] {
  const w: string[] = [];
  if (p.status === "amended") {
    w.push(
      p.amendedBy
        ? `تم تعديل هذا النص بموجب ${p.amendedBy}.`
        : "This provision has been amended.",
    );
  }
  if (p.status === "repealed") {
    w.push(
      p.effectiveTo
        ? `أُلغي هذا النص اعتباراً من ${p.effectiveTo.slice(0, 10)}.`
        : "This provision has been repealed.",
    );
  }
  if (p.status === "superseded") {
    w.push(
      p.supersededBy
        ? `تم استبدال هذا النص بـ ${p.supersededBy}.`
        : "This provision has been superseded.",
    );
  }
  return w;
}
