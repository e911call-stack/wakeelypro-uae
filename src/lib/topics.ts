// The one list of subjects used by both Legal Guides and Questions & Answers.
// Plain data only, so client components can import it.

export const TOPIC_LIST = [
  { key: "work", ar: "العمل والرواتب", en: "Work and salary" },
  { key: "renting", ar: "الإيجار", en: "Renting" },
  { key: "property", ar: "ملكية العقار", en: "Property ownership" },
  { key: "money", ar: "الأموال والشيكات", en: "Money and cheques" },
  { key: "consumer", ar: "التسوق وحقوق المستهلك", en: "Shopping and consumer rights" },
  { key: "courts", ar: "المحاكم والشكاوى", en: "Courts and complaints" },
  { key: "family", ar: "الأسرة", en: "Family" },
  { key: "traffic", ar: "المرور", en: "Traffic" },
  { key: "business", ar: "الأعمال", en: "Business" },
  { key: "other", ar: "أخرى", en: "Other" },
] as const;

export type TopicKey = (typeof TOPIC_LIST)[number]["key"];

/** Q&A practice-area slug → topic. Anything not listed lands in "other". */
const AREA_TOPIC: Record<string, TopicKey> = {
  employment: "work",
  "landlord-tenant": "renting",
  "real-estate": "property",
  banking: "money",
  consumer: "consumer",
  litigation: "courts",
  criminal: "courts",
  enforcement: "courts",
  "foreign-judgments": "courts",
  arbitration: "courts",
  mediation: "courts",
  family: "family",
  inheritance: "family",
  "estate-planning": "family",
  traffic: "traffic",
  commercial: "business",
  corporate: "business",
  contract: "business",
  ip: "business",
  tech: "business",
  "data-protection": "business",
  "e-transactions": "business",
  tax: "business",
};

export function topicForArea(areaSlug: string | null | undefined): TopicKey {
  return (areaSlug && AREA_TOPIC[areaSlug]) || "other";
}

export function parseTopic(value: string | null | undefined): TopicKey | null {
  return TOPIC_LIST.find((t) => t.key === value)?.key ?? null;
}

export function topicByKey(key: TopicKey) {
  return TOPIC_LIST.find((t) => t.key === key)!;
}
