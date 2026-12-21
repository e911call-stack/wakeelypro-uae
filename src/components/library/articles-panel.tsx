import Link from "next/link";
import { cookies } from "next/headers";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  ScrollText,
  ShieldCheck,
  ChevronLeft,
  ArrowRight,
} from "lucide-react";
import { ARTICLES, CATEGORIES } from "@/lib/learn-data";
import { LearnBrowser } from "@/components/learn-browser";

type SP = { [key: string]: string | string[] | undefined };

function asArray(v: string | string[] | undefined): string[] {
  if (!v) return [];
  if (Array.isArray(v)) return v;
  // Tolerate accidental comma-joined values (e.g. "?cat=a,b") — split on comma
  // so older shared links still work.
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export async function ArticlesPanel({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const sp = await searchParams;

  // Initial filter state from the URL so shared/deep links keep working.
  const validKeys = new Set(CATEGORIES.map((c) => c.key as string));
  const initialCats = asArray(sp.cat).filter((k) => validKeys.has(k));
  const initialQuery = asArray(sp.q)[0] ?? "";

  // Only the fields the list view needs are sent to the client (keeps the
  // client bundle lean — the heavy article `content` blocks stay on the server).
  const articles = ARTICLES.map((a) => ({
    slug: a.slug,
    category: a.category,
    title: a.title,
    excerpt: a.excerpt,
    readTime: a.readTime,
    publishedAt: a.publishedAt,
    lawReferences: a.lawReferences,
    tags: a.tags,
    keyQuestions: a.keyQuestions,
  }));

  const categories = CATEGORIES.map((c) => ({
    key: c.key,
    ar: c.ar,
    en: c.en,
    description: c.description,
    color: c.color,
  }));

  return (
    <div className="container-page py-10">
      <div className="mb-8 text-center">
        <Badge tone="info" icon={<BookOpen className="h-3.5 w-3.5" />}>
          {t("مركز المعرفة القانونية", "Legal Knowledge Hub")}
        </Badge>
        <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
          {t("تعلّم عن حقوقك بالعربية", "Learn about your rights")}
        </h1>
        <p className="mt-2 max-w-2xl mx-auto text-sm text-ink-600">
          {t(
            "مقالات تفصيلية تشرح حقوقك في مجالات الإيجار والعمل والمرور وحماية المستهلك والأسرة، مدعومة بإحالات إلى القوانين الإماراتية النافذة.",
            "Detailed articles explaining your rights in rental, employment, traffic, consumer, and family law, backed by references to current UAE legislation.",
          )}
        </p>
      </div>

      <LearnBrowser
        locale={locale}
        articles={articles}
        categories={categories}
        initialCats={initialCats}
        initialQuery={initialQuery}
      />

      <div className="mt-12 grid gap-6 md:grid-cols-2">
        <Card>
          <CardBody>
            <Badge tone="info" icon={<ScrollText className="h-3.5 w-3.5" />}>
              {t("المرجع القانوني", "Legal Reference")}
            </Badge>
            <h3 className="mt-3 text-xl font-extrabold text-ink-900">
              {t("قوانين إماراتية نافذة", "Current UAE laws")}
            </h3>
            <p className="mt-2 text-sm leading-7 text-ink-600">
              {t(
                "تستند المقالات إلى نصوص قانونية إماراتية سارية المفعول، بما في ذلك:",
                "Articles are based on current UAE legislation, including:",
              )}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm text-ink-700">
              <li>{t("• قانون المالكين والمستأجرين رقم 22 لسنة 1974", "• Landlords & Tenants Law No. 22 of 1974")}</li>
              <li>{t("• قانون العمل رقم 8 لسنة 1996 وتعديلاته", "• Labor Law No. 8 of 1996 and amendments")}</li>
              <li>{t("• قانون المرور رقم 9 لسنة 1984", "• Traffic Law No. 9 of 1984")}</li>
              <li>{t("• قانون حماية المستهلك رقم 7 لسنة 2017", "• Consumer Protection Law No. 7 of 2017")}</li>
              <li>{t("• قانون الأحوال الشخصية رقم 36 لسنة 2010", "• Personal Status Law No. 36 of 2010")}</li>
            </ul>
            <p className="mt-3 text-xs text-ink-500">
              <a
                href="https://www.lob.gov.ae"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-brand-700 hover:underline"
              >
                <ChevronLeft className="h-3 w-3 rtl:rotate-180" />
                {t("دائرة التشريع والرأي (المصدر الرسمي)", "Legislation & Opinion Bureau (official source)")}
              </a>
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-ink-900">{t("ملاحظة مهمة", "Important note")}</h3>
                <p className="mt-1 text-sm leading-7 text-ink-600">
                  {t(
                    "المقالات على هذا الموقع لأغراض تثقيفية فقط ولا تُعد استشارة قانونية. للحصول على نصيحة مخصصة لحالتك، استشر محامياً مرخصاً.",
                    "The articles on this site are for educational purposes only and do not constitute legal advice. For advice specific to your situation, consult a licensed lawyer.",
                  )}
                </p>
                <Link
                  href="/lawyers"
                  className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
                >
                  {t("تصفح دليل المحامين", "Browse lawyer directory")}
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </Link>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
