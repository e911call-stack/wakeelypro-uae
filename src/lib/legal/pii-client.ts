/**
 * Client-side PII detection — same logic as lib/legal/pii.ts
 * but without the "server-only" guard so it can run in the browser.
 * KEEP THE PATTERNS IN SYNC with src/lib/legal/pii.ts.
 */

const REDACTED = "[معلومات محذوفة]";

export type PiiDetection = {
  sanitized: string;
  detections: Array<{ kind: string; preview: string; index: number }>;
  hasPii: boolean;
};

// UAE patterns:
//  - phone: +971 5x mobiles (or local 05x), UAE landlines tolerated broadly
//  - emirates_id: 784-XXXX-XXXXXXX-X (15 digits, hyphenated or plain)
//  - iban: AE + 2 check digits + 21 chars (UAE IBANs are 23 chars, often grouped by spaces)
const patterns: Array<{ kind: string; re: RegExp }> = [
  { kind: "phone", re: /(\+971|\b971|0)?\s?5\d\s?\d{3}\s?\d{4}/g },
  { kind: "emirates_id", re: /\b784[-\s]?\d{4}[-\s]?\d{7}[-\s]?\d\b/g },
  { kind: "email", re: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { kind: "iban", re: /\bAE\d{2}(?:\s?[A-Z0-9]{4}){3,5}\s?[A-Z0-9]{0,4}\b/gi },
  { kind: "bank_account", re: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{0,6}\b/g },
  { kind: "card", re: /\b\d{13,19}\b/g },
  { kind: "national_id", re: /\b\d{10,12}\b/g },
  { kind: "case_number", re: /(رقم\s?القضية|case\s?no\.?|#)\s?\d{1,12}/gi },
];

export function detectPii(text: string): PiiDetection {
  const detections: PiiDetection["detections"] = [];
  let sanitized = text;

  for (const { kind, re } of patterns) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const preview = m[0].slice(0, 4) + "…";
      detections.push({ kind, preview, index: m.index });
    }
    sanitized = sanitized.replace(re, REDACTED);
  }

  const passportRe = /(passport|جواز\s?سفر)\s?:?\s?([A-Z0-9]{6,12})/gi;
  let pm: RegExpExecArray | null;
  while ((pm = passportRe.exec(text)) !== null) {
    detections.push({ kind: "passport", preview: pm[2].slice(0, 4) + "…", index: pm.index });
  }
  sanitized = sanitized.replace(passportRe, (_full, p1) => `${p1}: ${REDACTED}`);

  const addressRe =
    /(شارع|طريق|زقاق|avenue|street|road|st\.?|sheikh zayed road)\s+[^,،\n]{3,40},?\s?(دبي|أبوظبي|الشارقة|عجمان|العين|رأس الخيمة|الفجيرة|أم القيوين|dubai|abu dhabi|sharjah|ajman|fujairah|ras al khaimah|umm al quwain|al ain)/gi;
  let am: RegExpExecArray | null;
  while ((am = addressRe.exec(text)) !== null) {
    detections.push({ kind: "address", preview: am[0].slice(0, 10) + "…", index: am.index });
  }
  sanitized = sanitized.replace(addressRe, REDACTED);

  return { sanitized, detections, hasPii: detections.length > 0 };
}
