import { cookies } from "next/headers";
import { DisclaimerAcceptButton } from "@/components/disclaimer-accept-button";
import { AlertTriangle, ShieldCheck, Scale, Search } from "lucide-react";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function DisclaimerPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;

  const sections = [
    {
      icon: AlertTriangle,
      title: t("ليست استشارة قانونية", "Not Legal Advice"),
      text: t("أي تحليل أو معلومات تقدمها المنصة لا تُعد، بأي حال من الأحوال، استشارة قانونية رسمية، ولا تنشئ علاقة محامي-موكل بينك وبين المنصة أو أي من المحامين المعروضين فيها.", "Any analysis or information provided by the platform does not, under any circumstances, constitute formal legal advice, nor does it create an attorney-client relationship between you and the platform or any of the lawyers listed on it."),
    },
    {
      icon: AlertTriangle,
      title: t("لا ضمان للدقة", "No Guarantee of Accuracy"),
      text: t("على الرغم من أن المنصة تعتمد على تقنيات RAG واسترجاع المعلومات من القانون الإماراتي، إلا أن دقة المخرجات غير مضمونة بنسبة 100%. قد تحتوي التحليلات على أخطاء أو حذف لمعلومات مهمة.", "Although the platform relies on RAG technologies and information retrieval from UAE law, the accuracy of outputs is not guaranteed at 100%. Analyses may contain errors or omit important information."),
    },
    {
      icon: Search,
      title: t("الرجوع إلى محامٍ مرخّص", "See a Licensed Lawyer"),
      text: t("لأي قرار قانوني جوهري، يُرجى استشارة محامٍ مرخص في دولة الإمارات العربية المتحدة. يمكنك تصفّح دليل المحامين المرخصين واختيار من تتواصل معه بنفسك.", "For any material legal decision, please see a licensed lawyer in the United Arab Emirates. You may browse the directory of licensed lawyers and choose whom to contact yourself."),
    },
    {
      icon: Scale,
      title: t("حدود المسؤولية", "Limitation of Liability"),
      text: t("لا تتحمّل المنصة أو شركاؤها أو موظفوها أي مسؤولية عن أي أضرار ناتجة عن الاعتماد على المعلومات المقدمة عبر المنصة.", "The platform, its partners, and employees assume no liability for any damages resulting from reliance on the information provided through the platform."),
    },
  ];

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-100 text-brand-700">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900 sm:text-3xl">
            {t("إخلاء المسؤولية الكامل", "Full Disclaimer")}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {t("آخر تحديث: أغسطس 2026", "Last updated: August 2026")}
          </p>
        </div>
      </div>

      <p className="mt-6 text-sm leading-7 text-ink-600">
        {t("يُرجى قراءة إخلاء المسؤولية التالي بعناية قبل استخدام المنصة.", "Please read the following disclaimer carefully before using the platform.")}
      </p>

      <div className="mt-8 space-y-6">
        {sections.map((section) => (
          <div key={section.title} className="flex gap-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink-100 text-ink-600">
              <section.icon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink-900">{section.title}</h2>
              <p className="mt-2 text-sm leading-7 text-ink-700">{section.text}</p>
            </div>
          </div>
        ))}
      </div>

      <DisclaimerAcceptButton />
    </div>
  );
}
