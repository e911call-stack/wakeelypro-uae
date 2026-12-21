import Link from "next/link";
import {cookies} from "next/headers";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Compass, Search, GavelIcon, Briefcase, Wallet, Coins, ShoppingBag, ShieldCheck, AlertTriangle, ArrowLeft, MessageSquareWarning} from "lucide-react";
import {GUIDES, GUIDE_CATEGORIES, getGuidesByCategory, type GuideCategory} from "@/lib/guides-data";
import {matchesText} from "@/lib/library-search";
import {SeverityBadge} from "@/components/guide-content";

const ICONS: Record<GuideCategory, typeof GavelIcon> = {
  court: GavelIcon,
  labor: Briefcase,
  financial: Wallet,
  debts: Coins,
  consumer: ShoppingBag,
  guarantee: ShieldCheck,
  complaints: MessageSquareWarning,
};

type SP = { [key: string]: string | string[] | undefined };
function asArray(v: string | string[] | undefined): string[] {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

function toggleParam(current: string[], value: string): string[] {
  const set = new Set(current);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return Array.from(set);
}

function buildHref(sp: SP, changes: Record<string, string | string[] | undefined>): string {
  const next = new URLSearchParams();
  const merged: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(sp)) {
    if (k === "tab" || changes[k] !== undefined) continue;
    const arr = asArray(v);
    if (arr.length) merged[k] = arr;
  }
  for (const [k, v] of Object.entries(changes)) {
    if (v === undefined) continue;
    const arr = Array.isArray(v) ? v : asArray(v);
    if (arr.length) merged[k] = arr;
  }
  for (const [k, arr] of Object.entries(merged)) {
    for (const item of arr) next.append(k, item);
  }
  const s = next.toString();
  return s ? `/library?tab=guides&${s}` : "/library?tab=guides";
}

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export async function GuidesPanel({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  const sp = await searchParams;
  const cat = asArray(sp.cat);
  const q = (asArray(sp.q)[0] ?? "").toLowerCase().trim();
  const hasFilter = cat.length > 0 || q.length > 0;

  let filtered = GUIDES;
  if (cat.length) {
    filtered = filtered.filter((g) => cat.includes(g.category));
  }
  if (q) {
    filtered = filtered.filter((g) => {
      const blob = [
        g.title.ar,
        g.title.en,
        g.excerpt.ar,
        g.excerpt.en,
        g.tags.join(" "),
      ]
        .join(" ")
        .toLowerCase();
      return matchesText(blob, q);
    });
  }

  return (
    <div className="container-page py-10">
      {/* Header */}
      <div className="mb-10 text-center">
        <Badge tone="info" icon={<Compass className="h-3.5 w-3.5" />}>
          {t("ماذا أفعل؟", "What Should I Do?")}
        </Badge>
        <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
          {t("أدلة عملية خطوة بخطوة", "Step-by-Step Practical Guides")}
        </h1>
        <p className="mt-2 max-w-2xl mx-auto text-sm text-ink-600">
          {t(
            "دليلك عند استلام تبليغ أو إنهاء عمل أو مطالبة مالية أو مشكلة استهلاكية. كل دليل يوضح خطوات محددة ويُساعدك على فهم موقفك.",
            "Your guide when you receive a notice, face termination, get a financial claim, or have a consumer issue. Each guide outlines clear steps and helps you understand your situation."
          )}
        </p>
      </div>

      {/* Category cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {GUIDE_CATEGORIES.map((c) => {
          const Icon = ICONS[c.key];
          const count = getGuidesByCategory(c.key).length;
          return (
            <Link
              key={c.key}
              href={`/library?tab=guides&cat=${c.key}`}
              className="group"
            >
              <div
                className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${c.color} p-5 text-white shadow-md transition-transform group-hover:-translate-y-1`}
              >
                <Icon className="h-7 w-7 opacity-90" />
                <h3 className="mt-3 text-base font-bold">
                  {locale === "ar" ? c.ar : c.en}
                </h3>
                <div className="mt-2 text-[10px] font-semibold opacity-75">
                  {count} {t("دليل", "guides")}
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Search + Filter */}
      <div className="mt-10">
        <Card>
          <CardBody>
            <form action="/library" method="get" className="mb-4">
              <input type="hidden" name="tab" value="guides" />
              <div className="relative">
                <Search className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder={t("ابحث في الأدلة...", "Search guides...")}
                  className="w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 pe-10 text-sm text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
                {cat.map((c) => (
                  <input key={c} type="hidden" name="cat" value={c} />
                ))}
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink-500">
                {t("التصفية:", "Filter:")}
              </span>
              {GUIDE_CATEGORIES.map((c) => {
                const Icon = ICONS[c.key];
                const active = cat.includes(c.key);
                return (
                  <Link
                    key={c.key}
                    href={buildHref(sp, { cat: toggleParam(cat, c.key) })}
                    scroll={false}
                    className={
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors " +
                      (active
                        ? "border-brand-500 bg-brand-500 text-white shadow-sm"
                        : "border-ink-200 bg-white text-ink-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700")
                    }
                  >
                    <Icon className="h-3 w-3" />
                    {locale === "ar" ? c.ar : c.en}
                  </Link>
                );
              })}
              {hasFilter && (
                <Link
                  href="/library?tab=guides"
                  className="ms-auto text-xs font-semibold text-brand-700 hover:text-brand-800"
                >
                  {t("مسح الفلاتر", "Clear filters")}
                </Link>
              )}
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Guides grid */}
      <div className="mt-8">
        <div className="mb-4 flex items-end justify-between gap-2">
          <h2 className="text-2xl font-extrabold text-ink-900">
            {hasFilter
              ? `${filtered.length} ${t("دليل", "guides")}`
              : t("جميع الأدلة", "All Guides")}
          </h2>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-300 bg-white py-16 text-center">
            <p className="text-base font-semibold text-ink-800">
              {t("لا توجد أدلة تطابق بحثك.", "No guides match your search.")}
            </p>
            <Link
              href="/library?tab=guides"
              className="mt-4 inline-block text-sm font-semibold text-brand-700 hover:text-brand-800"
            >
              {t("عرض جميع الأدلة", "View all guides")}
            </Link>
          </div>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((g) => {
              const category = GUIDE_CATEGORIES.find((c) => c.key === g.category);
              const Icon = ICONS[g.category];
              return (
                <li key={g.slug}>
                  <Link href={`/guides/${g.slug}`} className="group block h-full">
                    <Card className="h-full transition-shadow group-hover:shadow-md">
                      <CardBody className="flex h-full flex-col space-y-3">
                        <div className="flex items-center gap-2">
                          {category && (
                            <Badge tone="info" icon={<Icon className="h-3 w-3" />}>
                              {locale === "ar" ? category.ar : category.en}
                            </Badge>
                          )}
                          <SeverityBadge severity={g.severity} />
                        </div>
                        <h3 className="text-base font-bold text-ink-900 group-hover:text-brand-700">
                          {locale === "ar" ? g.title.ar : g.title.en}
                        </h3>
                        <p className="line-clamp-3 text-sm leading-7 text-ink-600">
                          {locale === "ar" ? g.excerpt.ar : g.excerpt.en}
                        </p>
                        <div className="mt-auto flex items-center justify-between border-t border-ink-100 pt-3">
                          <div className="flex flex-wrap gap-1">
                            {g.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md bg-ink-100 px-1.5 py-0.5 text-[11px] text-ink-600"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                          <ArrowLeft className="h-3.5 w-3.5 text-ink-400 transition-transform group-hover:-translate-x-1 rtl:rotate-180" />
                        </div>
                      </CardBody>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Bottom disclaimer */}
      <div className="mt-12">
        <Card className="border-brand-200 bg-brand-50/50">
          <CardBody className="flex items-start gap-4 p-6">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-700">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-ink-900">
                {t("ملاحظة مهمة", "Important note")}
              </h3>
              <p className="mt-1.5 text-sm leading-7 text-ink-600">
                {t(
                  "هذه الأدلة لأغراض تثقيفية ولا تُعدّ استشارة قانونية. للحصول على نصيحة مخصصة لحالتك، استشر محامياً مرخصاً.",
                  "These guides are for educational purposes and do not constitute legal advice. For advice specific to your situation, consult a licensed lawyer."
                )}
              </p>
              <Link
                href="/lawyers"
                className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                {t("تصفح دليل المحامين", "Browse lawyer directory")}
                <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
