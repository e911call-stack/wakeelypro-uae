import Link from "next/link";
import { cookies } from "next/headers";
import { FileText, Home, Briefcase, HardHat, Handshake, Banknote, ShieldCheck, ArrowLeft, AlertTriangle, AlertCircle, CheckCircle2, } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { contractTemplates } from "@/lib/contracts/templates";
import type { RiskLevel } from "@/lib/contracts/templates";
import type { Locale } from "@/lib/i18n";
const iconMap: Record<string, typeof FileText> = {
  FileText,
  Home,
  Briefcase,
  HardHat,
  Handshake,
  Banknote,
  ShieldCheck,
};
const riskConfig: Record<RiskLevel, { tone: "success" | "warning" | "danger"; labelAr: string; labelEn: string; icon: typeof AlertCircle }> = {
  low: { tone: "success", labelAr: "مخاطر منخفضة", labelEn: "Low Risk", icon: CheckCircle2 },
  medium: { tone: "warning", labelAr: "مخاطر متوسطة", labelEn: "Medium Risk", icon: AlertTriangle },
  high: { tone: "danger", labelAr: "مخاطر مرتفعة", labelEn: "High Risk", icon: AlertCircle },
};
export const metadata = {
  title: "مولّد العقود | WakeelyPro",
  description: "أنشئ عقودك القانونية المخصصة وفق القانون الإماراتي",
};
export default async function ContractsPage() {
  const cookieStore = await cookies();
  const locale: Locale = cookieStore.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  const isAr = locale === "ar";
  return (
    <div className="container-page pb-24 lg:pb-12">
      {/* Hero */}
      <div className="py-10 sm:py-14">
        <div className="mx-auto max-w-2xl text-center">
          <Badge tone="info" icon={<FileText className="h-3.5 w-3.5" />} className="mb-4">
            {isAr ? "مولّد العقود الذكي" : "Smart Contract Generator"}
          </Badge>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink-900 sm:text-3xl lg:text-4xl">
            {isAr ? "أنشئ عقدك القانوني المخصص" : "Generate Your Custom Legal Contract"}
          </h1>
          <p className="mt-3 text-base leading-7 text-ink-600 sm:text-lg">
            {isAr
              ? "عقود مخصصة حسب احتياجك، مبنية على قوالب إماراتية مراجعة، مع تصنيف المخاطر وتحذيرات ذكية."
              : "Custom contracts based on your needs, built on reviewed UAE templates with risk classification and smart warnings."}
          </p>
        </div>
      </div>

      {/* How it works */}
      <div className="mx-auto mb-10 max-w-3xl">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              step: isAr ? "1" : "1",
              title: isAr ? "اختر نوع العقد" : "Choose Contract Type",
              desc: isAr
                ? "اختر من بين 6 أنواع عقود مخصصة"
                : "Choose from 6 custom contract types",
            },
            {
              step: isAr ? "2" : "2",
              title: isAr ? "أجب عن الأسئلة" : "Answer Questions",
              desc: isAr
                ? "املأ بياناتك عبر نموذج ذكي مع شرح لكل سؤال"
                : "Fill your data via a smart form with explanations for each question",
            },
            {
              step: isAr ? "3" : "3",
              title: isAr ? "استلم مسودتك" : "Get Your Draft",
              desc: isAr
                ? "احصل على عقد مخصص جاهز للمراجعة والتوقيع"
                : "Get a custom contract ready for review and signing",
            },
          ].map((item) => (
            <div key={item.step} className="flex items-start gap-3 rounded-xl border border-ink-200 bg-white p-4">
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">
                {item.step}
              </div>
              <div>
                <h3 className="text-sm font-bold text-ink-900">{item.title}</h3>
                <p className="mt-0.5 text-xs leading-5 text-ink-500">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Important Notice */}
      <div className="mx-auto mb-10 max-w-3xl">
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-amber-800">
                {isAr ? "تنبيه مهم" : "Important Notice"}
              </h3>
              <p className="mt-1 text-xs leading-6 text-amber-700">
                {isAr
                  ? "هذه الأداة تُنتج مسودات عقود مخصصة بناءً على إجاباتك. لا تُغني عن استشارة محامٍ مرخص، خصوصاً للعقود مرتفعة القيمة أو المعقدة. لا تُعدّ الوثيقة المولدة سنداً تنفيذياً."
                  : "This tool generates draft contracts based on your answers. It does not replace a licensed attorney, especially for high-value or complex contracts. The generated document is not an executive instrument."}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Template Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {contractTemplates.map((template) => {
          const Icon = iconMap[template.icon] || FileText;
          const risk = riskConfig[template.riskLevel];
          const RiskIcon = risk.icon;
          return (
            <Link key={template.slug} href={`/contracts/${template.slug}/generate`}>
              <Card className="group h-full cursor-pointer transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-brand-300">
                <CardBody className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-600 text-white shadow-md group-hover:scale-110 transition-transform">
                      <Icon className="h-6 w-6" />
                    </div>
                    <Badge tone={risk.tone} icon={<RiskIcon className="h-3 w-3" />}>
                      {isAr ? risk.labelAr : risk.labelEn}
                    </Badge>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-ink-900 group-hover:text-brand-700 transition-colors">
                    {isAr ? template.nameAr : template.nameEn}
                  </h3>
                  <p className="mt-1.5 flex-1 text-sm leading-6 text-ink-500">
                    {isAr ? template.descriptionAr : template.descriptionEn}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-3">
                    <span className="text-xs text-ink-400">
                      {isAr ? `${template.fields.length} سؤال` : `${template.fields.length} questions`}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 group-hover:text-brand-700">
                      {isAr ? "ابدأ الآن" : "Get Started"}
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </CardBody>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
