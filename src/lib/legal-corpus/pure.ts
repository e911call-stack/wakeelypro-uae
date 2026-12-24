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

/**
 * Currency is only *confirmed* when the row says in_force AND an effective
 * date is recorded AND the row is not flagged unverified. A bare `in_force`
 * default (bulk/crawled rows) is a claim, not a verification.
 */
export function isCurrencyConfirmed(p: {
  status: "in_force" | "amended" | "repealed" | "superseded";
  effectiveFrom?: string | null;
  verified?: boolean | null;
}): boolean {
  return p.status === "in_force" && Boolean(p.effectiveFrom) && p.verified !== false;
}

/** Build the warnings array for a provision. Pure / testable. */
export function statusWarnings(p: {
  status: "in_force" | "amended" | "repealed" | "superseded";
  amendedBy: string | null;
  supersededBy: string | null;
  effectiveTo: string | null;
  effectiveFrom?: string | null;
  verified?: boolean | null;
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
  if (p.verified === false) {
    w.push(
      "لم يتم التحقق من هذا النص مقابل النص الرسمي بعد (verified: false) — يجب التحقق من المصدر الرسمي قبل الاعتماد عليه. " +
        "This entry has not been verified against the official text yet — verify at the official source before relying on it.",
    );
  }
  if (p.status === "in_force" && !p.effectiveFrom) {
    w.push(
      "لا يوجد تاريخ نفاذ مسجل لهذا النص في القاعدة — لم يتم التحقق من سريانه من بيانات القاعدة وحدها. " +
        "No effective date is recorded for this provision — its currency has not been verified from corpus data alone.",
    );
  }
  return w;
}
