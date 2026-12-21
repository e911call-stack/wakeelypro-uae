import Link from "next/link";
import { cookies } from "next/headers";
import { mockAnalyses } from "@/lib/mock-data";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileCheck2, Plus, ArrowLeft } from "lucide-react";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function AnalysesPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;

  const dtLabel = (dt: string) => {
    const map: Record<string, string> = {
      rental: t("عقد إيجار", "Rental contract"),
      employment: t("إنذار عمل", "Employment notice"),
      traffic: t("مخالفة مرورية", "Traffic violation"),
      consumer: t("عقد استهلاكي", "Consumer contract"),
    };
    return map[dt] ?? t("وثيقة عامة", "General document");
  };

  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="info" icon={<FileCheck2 className="h-3.5 w-3.5" />}>
            {t("نماذج تحليل", "Sample analyses")}
          </Badge>
          <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("تحليلات لوثائق شائعة", "Analyses of common documents")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t("تعرّف على شكل التحليل الكامل عبر أمثلة توضيحية. هذه ليست وثائق حقيقية لمستخدمين.", "See what a full analysis looks like through illustrative examples. These are not real users' documents.")}
          </p>
        </div>
        <Link href="/intake">
          <Button icon={<Plus className="h-4 w-4" />}>{t("جرّب بنفسك", "Try it yourself")}</Button>
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {mockAnalyses.map((a) => (
          <Card key={a.id} className="flex flex-col">
            <CardHeader
              icon={<FileCheck2 className="h-5 w-5" />}
              title={a.documentTitle}
              description={`${t("تحليل:", "Analysis:")} ${dtLabel(a.documentType)}`}
            />
            <CardBody className="flex-1 space-y-3">
              <p className="line-clamp-3 text-sm leading-7 text-ink-600">
                {a.summary}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    a.lawyerScore === "HIGH"
                      ? "danger"
                      : a.lawyerScore === "MEDIUM"
                        ? "warning"
                        : "success"
                  }
                >
                  {t("محامي:", "Lawyer:")} {a.lawyerScore === "HIGH" ? t("عالية", "High") : a.lawyerScore === "MEDIUM" ? t("متوسطة", "Medium") : t("منخفضة", "Low")}
                </Badge>
                {/* These are invented examples: no review status, confidence
                    score or date is shown, so nothing implies a real lawyer
                    approved them. */}
                <Badge tone="warning">{t("نموذج توضيحي", "Illustrative sample")}</Badge>
              </div>
              <div className="flex items-center gap-3 text-xs text-ink-500">
                <span>{a.rights.length} {t("حقوق", "rights")} · {a.risks.length} {t("مخاطر", "risks")}</span>
              </div>
            </CardBody>
            <div className="border-t border-ink-100 p-4">
              <Link href={`/analyses/${a.id}`}>
                <Button variant="outline" size="sm" className="w-full" iconEnd={<ArrowLeft className="h-3.5 w-3.5" />}>
                  {t("اقرأ التحليل الكامل", "Read full analysis")}
                </Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

