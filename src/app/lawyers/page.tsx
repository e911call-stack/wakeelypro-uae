import type {Metadata} from "next";
import Link from "next/link";
import {cookies} from "next/headers";
import {prisma} from "@/lib/db";
import {specialtyLabels, cityLabels} from "@/lib/mock-data";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {CheckCircle2, Gavel, MapPin, Globe2, Sparkles, Search, MessageCircle} from "lucide-react";
import {cn} from "@/lib/utils";
import {DIRECTORY_SELECT, DIRECTORY_ORDER_BY, buildDirectoryWhere} from "@/lib/directory";

export const metadata: Metadata = {
  title: "دليل المحامين المرخصين في الإمارات (تم التحقق من رقم العضوية في النقابة)",
  description:
    "دليل مجاني للمحامين المرخصين في الإمارات (تم التحقق من رقم العضوية في النقابة). يُعرض المحامون دون ترتيب أو تقييم أو توصية، والاختيار والتواصل مسؤولية المستخدم.",
  alternates: { canonical: "/lawyers" },
};

type SP = { [key: string]: string | string[] | undefined };

function asArray(v: string | string[] | undefined): string[] {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

function toggleParam(current: string[], value: string): string {
  const set = new Set(current);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return Array.from(set).join(",");
}

function buildHref(
  sp: SP,
  changes: Record<string, string | undefined>,
): string {
  const next = new URLSearchParams();
  const merged: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (changes[k] !== undefined) continue;
    const arr = asArray(v);
    if (arr.length) merged[k] = arr;
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined) continue;
    if (v) merged[k] = [v];
  }
  for (const [k, arr] of Object.entries(merged)) {
    for (const item of arr) next.append(k, item);
  }
  const s = next.toString();
  return s ? `/lawyers?${s}` : "/lawyers";
}

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

/**
 * Lawyers directory — neutral list, real DB data.
 *
 * Compliance rules (see src/lib/directory.ts): alphabetical order identical
 * for every lawyer, filters only (specialty, city, language), no ratings,
 * no fees, no badges other than "Licensed - Bar number verified", and no
 * read of subscription/featured/rating fields.
 */
async function getLawyers(filters: {
  spec: string[];
  city: string[];
  language: string[];
  q: string;
}) {
  try {
    const lawyers = await prisma.lawyerProfile.findMany({
      where: buildDirectoryWhere(filters),
      orderBy: DIRECTORY_ORDER_BY,
      take: 100,
      select: DIRECTORY_SELECT,
    });

    return lawyers.map((l) => ({
      id: l.id,
      name: l.user.name,
      barNumber: l.barNumber,
      verified: l.verified,
      specialties: l.specialties,
      cities: l.cities,
      languages: l.languages,
    }));
  } catch {
    return [];
  }
}

function FilterPill({
  active,
  href,
  label,
}: {
  active: boolean;
  href: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      rel="nofollow"
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "border-brand-500 bg-brand-50 text-brand-700"
          : "border-ink-200 bg-white text-ink-600 hover:bg-ink-50",
      )}
    >
      {label}
    </Link>
  );
}

function FilterGroup({
  label,
  options,
  activeValues,
  buildHref,
}: {
  label: string;
  options: { v: string; l: string }[];
  activeValues: string[];
  buildHref: (v: string) => string;
}) {
  return (
    <div>
      <div className="mb-1.5 text-sm font-medium text-ink-700">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <FilterPill
            key={o.v}
            label={o.l}
            active={activeValues.includes(o.v)}
            href={buildHref(o.v)}
          />
        ))}
      </div>
    </div>
  );
}

export default async function LawyersPage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const locale = await getLocale();
  const sp = await searchParams;
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const specFilter = asArray(sp.spec);
  const cityFilter = asArray(sp.city);
  const langFilter = asArray(sp.lang).filter((l) => l === "ar" || l === "en");
  const q = (asArray(sp.q)[0] ?? "").toLowerCase().trim();

  const lawyers = await getLawyers({
    spec: specFilter,
    city: cityFilter,
    language: langFilter,
    q,
  });

  // All specialties/cities from the DB (for filter pills) — fall back to
  // the static labels if the DB has no lawyers yet.
  const allSpecialties = Array.from(new Set(lawyers.flatMap((l) => l.specialties)));
  const allCities = Array.from(new Set(lawyers.flatMap((l) => l.cities)));
  const hasAnyFilter =
    specFilter.length > 0 || cityFilter.length > 0 || langFilter.length > 0 || q.length > 0;

  return (
    <div className="container-page py-10" dir={locale === "ar" ? "rtl" : "ltr"}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="info" icon={<Sparkles className="h-3.5 w-3.5" />}>
            {t("دليل المحامين المرخصين (تم التحقق من رقم العضوية في النقابة)", "Directory of licensed lawyers (Bar membership number verified)")}
          </Badge>
          <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("محامون مرخّصون في الإمارات", "Licensed lawyers in UAE")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-600">
            {t(
              "تصفّح الدليل وصفِّ حسب التخصص والمدينة واللغة. تم التحقق من رقم العضوية في النقابة لكل محامٍ مدرج.",
              "Browse the directory and filter by specialty, city and language. Each listed lawyer's Bar membership number has been verified.",
            )}
          </p>
        </div>
        <div className="text-end">
          <div className="text-2xl font-extrabold text-brand-700">{lawyers.length}</div>
          <div className="text-xs text-ink-500">
            {hasAnyFilter ? t("نتيجة مطابقة", "matching results") : t("محامٍ مدرج", "lawyers listed")}
          </div>
        </div>
      </div>

      <p className="mb-4 rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs leading-6 text-ink-600">
        {t(
          "الدليل مجاني للمحامين ويعرض المحامين دون ترتيب أو تقييم أو توصية. لا تُوصي المنصة بأي محامٍ ولا تتبنّاه، والاختيار والتواصل مسؤولية المستخدم.",
          "The directory is free for lawyers and lists them without ranking, rating or recommendation. WakeelyPro does not recommend or endorse any lawyer. You choose whom to contact.",
        )}
      </p>


      <Card>
        <CardBody>
          <form action="/lawyers" method="get" className="mb-4">
            <div className="relative">
              <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
              <input
                type="search"
                name="q"
                defaultValue={q}
                placeholder={t(
                  "ابحث بالاسم أو رقم العضوية...",
                  "Search by name or Bar number...",
                )}
                className="w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 pe-10 text-sm text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
              {specFilter.map((s) => (
                <input key={"spec-" + s} type="hidden" name="spec" value={s} />
              ))}
              {cityFilter.map((c) => (
                <input key={"city-" + c} type="hidden" name="city" value={c} />
              ))}
              {langFilter.map((l) => (
                <input key={"lang-" + l} type="hidden" name="lang" value={l} />
              ))}
            </div>
          </form>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {allSpecialties.length > 0 && (
              <FilterGroup
                label={t("التخصص", "Specialty")}
                options={allSpecialties.map((s) => ({
                  v: s,
                  l: locale === "ar" ? specialtyLabels[s]?.ar ?? s : specialtyLabels[s]?.en ?? s,
                }))}
                activeValues={specFilter}
                buildHref={(v) => buildHref(sp, { spec: toggleParam(specFilter, v) })}
              />
            )}
            {allCities.length > 0 && (
              <FilterGroup
                label={t("المدينة", "City")}
                options={allCities.map((c) => ({
                  v: c,
                  l: locale === "ar" ? cityLabels[c]?.ar ?? c : cityLabels[c]?.en ?? c,
                }))}
                activeValues={cityFilter}
                buildHref={(v) => buildHref(sp, { city: toggleParam(cityFilter, v) })}
              />
            )}
            <FilterGroup
              label={t("اللغة", "Language")}
              options={[
                { v: "ar", l: t("عربي", "Arabic") },
                { v: "en", l: "English" },
              ]}
              activeValues={langFilter}
              buildHref={(v) => buildHref(sp, { lang: toggleParam(langFilter, v) })}
            />
          </div>

          {hasAnyFilter && (
            <div className="mt-3 flex items-center justify-between border-t border-ink-100 pt-3">
              <p className="text-xs text-ink-500">
                {lawyers.length} {t("محامٍ", "lawyers")}
              </p>
              <Link
                href="/lawyers"
                className="text-xs font-semibold text-brand-700 hover:text-brand-800"
              >
                {t("مسح الفلاتر", "Clear filters")}
              </Link>
            </div>
          )}
        </CardBody>
      </Card>

      {lawyers.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-ink-300 bg-white py-16 text-center">
          <p className="text-base font-semibold text-ink-800">
            {hasAnyFilter
              ? t("لا يوجد محامون يطابقون الفلاتر المحددة.", "No lawyers match the selected filters.")
              : t("لا يوجد محامون مدرجون حالياً.", "No lawyers are listed yet.")}
          </p>
          <p className="mt-1 text-sm text-ink-500">
            {hasAnyFilter
              ? t("جرّب توسيع نطاق البحث أو إزالة بعض الفلاتر.", "Try broadening your search or removing some filters.")
              : t("في هذه الأثناء، يمكنك تصفّح المكتبة القانونية.", "In the meantime, you can browse the legal library.")}
          </p>
          {hasAnyFilter ? (
            <Link
              href="/lawyers"
              className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              {t("عرض جميع المحامين", "View all lawyers")}
            </Link>
          ) : (
            <Link
              href="/library"
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              <MessageCircle className="h-4 w-4" />
              {t("المكتبة القانونية", "Legal library")}
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {lawyers.map((l) => (
            <Card key={l.id} className="flex flex-col overflow-hidden">
              <div className="border-b border-ink-100 p-5">
                <h3 className="text-base font-bold text-ink-900">{l.name}</h3>
                <div className="mt-2 flex items-center gap-1 text-xs text-ink-500">
                  <Gavel className="h-3 w-3" />
                  {t("رقم العضوية في النقابة:", "Bar number:")} {l.barNumber}
                </div>
                {l.verified && (
                  <div className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t("مرخّص - تم التحقق من رقم العضوية", "Licensed - Bar number verified")}
                  </div>
                )}
              </div>

              <CardBody className="flex-1 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {l.specialties.map((s) => (
                    <Badge key={s} tone="info">
                      {locale === "ar" ? specialtyLabels[s]?.ar ?? s : specialtyLabels[s]?.en ?? s}
                    </Badge>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs text-ink-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {l.cities
                      .map((c) => (locale === "ar" ? cityLabels[c]?.ar ?? c : cityLabels[c]?.en ?? c))
                      .join(t("، ", ", "))}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Globe2 className="h-3 w-3" />
                    {l.languages
                      .map((lang) => (lang === "ar" ? t("عربي", "Arabic") : "English"))
                      .join(t("، ", ", "))}
                  </span>
                </div>
              </CardBody>

              <div className="border-t border-ink-100 p-4">
                <Link href={`/lawyers/${l.id}`}>
                  <Button variant="outline" size="sm" className="w-full">
                    {t("عرض الملف", "View profile")}
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
