import type { Metadata } from "next";
import { cookies } from "next/headers";

export const metadata: Metadata = {
  title: "الأسعار والباقات",
  description:
    "تعرف على باقات WakeelyPro: تحليل الوثائق القانونية بالذكاء الاصطناعي لأغراض التوعية القانونية، وبرنامج إدارة المكتب للمحامين. دليل المحامين المرخصين مجاني ولا يتأثر بالاشتراكات.",
  alternates: { canonical: "/pricing" },
};
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LAWYER_REVIEW_ADDON_ENABLED } from "@/lib/compliance-flags";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Sparkles, X, Building2, Crown, Briefcase, Scale, Clock } from "lucide-react";
import Link from "next/link";
import { CONSULTATION_PRICE } from "@/lib/payments/shared";
import { BarFeeSchedule } from "@/components/pricing/bar-fee-schedule";
import { SubscriptionTerms } from "@/components/pricing/subscription-terms";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function PricingPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-3xl text-center">
        <Badge tone="info" icon={<Sparkles className="h-3.5 w-3.5" />}>
          {t("أسعار شفافة وبسيطة", "Transparent & simple pricing")}
        </Badge>
        <h1 className="mt-3 text-2xl font-extrabold text-ink-900 sm:text-3xl">
          {t("اختر الخطة المناسبة لك", "Choose the right plan for you")}
        </h1>
        <p className="mt-3 text-base text-ink-600">
          {t("أسعار بالدرهم الإماراتي. لا رسوم خفية.", "Prices in AED. No hidden fees.")}
        </p>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-3">
        <PlanCard
          name={t("مجاني", "Free")}
          icon={<Sparkles className="h-5 w-5" />}
          price="0"
          suffix={t("للأبد", "forever")}
          desc={t("ابدأ تجربة المنصة واطّلع على القيمة بدون التزام.", "Try the platform and see the value with no commitment.")}
          cta={t("ابدأ مجاناً", "Start free")}
          ctaHref="/intake"
          comingSoonLabel={t("قريباً", "coming soon")}
          features={[
            t("3 تحليلات في الشهر", "3 analyses per month"),
            t("ملخص + حقوق + التزامات", "Summary + rights + obligations"),
            t("الوصول لمركز المعرفة", "Access to learning hub"),
            t("قوالب أساسية", "Basic templates"),
          ]}
          notIncluded={[
            t("تصدير PDF", "PDF export"),
            t("مراجعة محامٍ للتحليل", "Lawyer review of analysis"),
            t("تقديم طلبات للمحامين", "Submit requests to lawyers"),
          ]}
        />
        <PlanCard
          name={t("تقرير مدفوع", "Paid Report")}
          icon={<Crown className="h-5 w-5" />}
          price="14.99"
          suffix={t("درهم / تقرير", "AED / report")}
          desc={t("تحليل مفصّل مع تقييم أوضح.", "Detailed analysis with clearer assessment.")}
          cta={t("تواصل معنا للشراء", "Contact us to buy")}
          ctaHref="mailto:support@wakeelypro.ae"
          popular
          popularBadge={t("الأكثر شعبية", "Most popular")}
          features={[
            t("كل مزايا المجاني", "Everything in Free"),
            t("تحليل واحد", "One analysis"),
          ]}
          comingSoonLabel={t("قريباً", "coming soon")}
          comingSoon={[
            t("تقرير PDF قابل للتصدير", "Exportable PDF report"),
            t("قوالب متقدمة (رسائل، إنذارات)", "Advanced templates (letters, notices)"),
            t("تقييم مفصّل مع السبب", "Detailed assessment with reason"),
            t("إمكانية إرفاقه بطلب محامٍ", "Attachable to lawyer request"),
          ]}
        />
        <PlanCard
          name={t("اشتراك شهري", "Monthly")}
          icon={<Building2 className="h-5 w-5" />}
          price="29.99"
          suffix={t("درهم / شهر", "AED / mo")}
          desc={t("للأشخاص الذين يحتاجون تحليلات متكررة.", "For people who need frequent analyses.")}
          cta={t("تواصل معنا للاشتراك", "Contact us to subscribe")}
          ctaHref="mailto:support@wakeelypro.ae"
          features={[
            t("10 تحليلات في الشهر", "10 analyses per month"),
            t("تقديم طلبات للمحامين", "Submit requests to lawyers"),
            t("دعم عبر البريد", "Email support"),
          ]}
          comingSoonLabel={t("قريباً", "coming soon")}
          comingSoon={[
            t("أولوية المعالجة", "Priority processing"),
            t("حفظ غير محدود للوثائق", "Unlimited document storage"),
            t("الوصول للأرشيف الكامل", "Full archive access"),
          ]}
        />
      </div>

      {LAWYER_REVIEW_ADDON_ENABLED && (
      <div className="mx-auto mt-16 max-w-2xl">
        <Card className="ring-2 ring-brand-600 shadow-lg">
          <div className="rounded-t-2xl bg-gradient-to-l from-brand-600 to-accent-500 px-5 py-3 text-center text-sm font-bold text-white">
            {t("هل تريد مراجعة بشرية من محامٍ مرخص؟", "Want human review from a licensed lawyer?")}
          </div>
          <CardBody className="text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <Scale className="h-8 w-8" />
            </div>
            <h3 className="mt-4 text-xl font-extrabold text-ink-900">
              {t("مراجعة محامٍ لكل تحليل", "Lawyer review per analysis")}
            </h3>
            <p className="mt-2 text-sm text-ink-600">
              {t("بعد حصولك على التحليل الآلي، يمكنك طلب مراجعة من محامٍ مرخص. سيراجع المحامي تحليلك ويقدم ملاحظاته المكتوبة. كل جولة استشارة تحتاج إلى دفع منفصل.", "After getting your AI analysis, you can request a licensed lawyer to review it and provide written feedback. Each consultation round requires a separate payment.")}
            </p>
            <div className="mt-6 rounded-xl bg-brand-50 p-6">
              <span className="text-4xl font-extrabold text-brand-700">{CONSULTATION_PRICE}</span>
              <span className="me-2 text-lg text-ink-600">{t("درهم", "AED")}</span>
              <p className="mt-1 text-sm text-ink-500">{t("لكل استشارة / لكل جولة", "per consultation / per round")}</p>
            </div>
            <ul className="mx-auto mt-6 max-w-sm space-y-3 text-start">
              {[
                t("مراجعة التحليل الآلي من محامٍ مرخص", "AI analysis review by a licensed lawyer"),
                t("ملاحظات مكتوبة ومفصلة", "Detailed written feedback"),
                t("إمكانية طلب جولات استشارية إضافية", "Additional consultation rounds available"),
                t("متابعة نفس المحامي عبر الجولات", "Same lawyer follows your case"),
              ].map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm text-ink-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  {f}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-ink-500">
              {t("* يتم تأكيد الدفع يدوياً. سيتم تعيين محامٍ خلال 24 ساعة من تأكيد الدفع.", "* Payment is confirmed manually. A lawyer will be assigned within 24 hours of payment confirmation.")}
            </p>
          </CardBody>
        </Card>
      </div>
      )}

      <div className="mt-16">
        <h2 className="text-center text-2xl font-extrabold text-ink-900">
          {t("للمحامين والمكاتب", "For lawyers & firms")}
        </h2>
        <p className="mt-2 text-center text-sm text-ink-600">
          {t("برنامج لإدارة المكتب (إدارة علاقات العملاء CRM وإدارة القضايا). الاشتراك لا يؤثر على الإدراج في الدليل ولا يمنح أي أفضلية فيه.", "Practice-management software (CRM and case management). A subscription does not affect directory listing and gives no advantage in it.")}
        </p>
        <p className="mx-auto mt-4 max-w-2xl rounded-xl bg-amber-50 p-3 text-center text-sm font-semibold text-amber-800">
          {t("الاشتراكات للمحامين قيد التفعيل حالياً. الأسعار معروضة للاطلاع، والتفعيل يتم بعد التواصل معنا.", "Lawyer subscriptions are being activated. Prices are shown for reference; activation is arranged by contacting us.")}
        </p>
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <LawyerPlan
            name="Basic"
            price="149"
            popularBadge={t("الأكثر شعبية", "Most popular")}
            comingSoonLabel={t("قريباً", "coming soon")}
            desc={t("أدوات إدارة المكتب الأساسية.", "Core practice-management tools.")}
            features={[
              t("إدارة علاقات العملاء (CRM)", "Client relationship management (CRM)"),
              t("إدارة القضايا", "Case management"),
              t("رسائل داخل التطبيق", "In-app messaging"),
              t("إحصائيات أساسية للمكتب", "Basic practice stats"),
            ]}
            perMonthLabel={t("درهم / شهر", "AED / mo")}
          />
          <LawyerPlan
            name="Pro"
            price="299"
            popular
            popularBadge={t("الأكثر شعبية", "Most popular")}
            desc={t("أدوات متقدمة لإدارة المكتب.", "Advanced practice-management tools.")}
            features={[
              t("كل مزايا Basic", "Everything in Basic"),
              t("تنظيم ملفات العملاء", "Client file management"),
            ]}
            comingSoonLabel={t("قريباً", "coming soon")}
            comingSoon={[
              t("لوحة تحليلات متقدمة للمكتب", "Advanced practice analytics"),
              t("نماذج استقبال مخصصة", "Custom intake forms"),
            ]}
            perMonthLabel={t("درهم / شهر", "AED / mo")}
          />
          <LawyerPlan
            name="Enterprise"
            price={t("تواصل معنا", "Contact us")}
            desc={t("للمكاتب الكبيرة والعيادات المتخصصة.", "For large firms and specialized practices.")}
            features={[]}
            comingSoonLabel={t("قريباً", "coming soon")}
            comingSoon={[
              t("حسابات متعددة للمحامين في المكتب", "Multiple lawyer accounts per firm"),
              t("خيارات العلامة البيضاء", "White-label options"),
              t("API للوصول إلى المنصة", "API access"),
              t("مدير حساب مخصص", "Dedicated account manager"),
              t("تقارير مالية شهرية", "Monthly financial reports"),
            ]}
            perMonthLabel={t("درهم / شهر", "AED / mo")}
          />
        </div>
      </div>

      <SubscriptionTerms locale={locale} />

      <BarFeeSchedule locale={locale} />

      <div className="mt-16">
        <h2 className="text-center text-2xl font-extrabold text-ink-900">
          {t("الأسئلة الشائعة", "Frequently asked questions")}
        </h2>
        <div className="mx-auto mt-8 max-w-3xl space-y-3">
          <FaqItem
            q={t("هل يراجع محامٍ التحليل الآلي؟", "Is the AI analysis reviewed by a lawyer?")}
            a={t("لا. التحليل مولّد بالذكاء الاصطناعي لأغراض التوعية القانونية العامة ولا يراجعه محامٍ وقد يحتوي على أخطاء، وليس استشارة قانونية.", "No. The analysis is AI-generated for general legal education, is not reviewed by a lawyer, may contain errors, and is not legal advice.")}
          />
          <FaqItem
            q={t("هل يتجدد الاشتراك الشهري تلقائياً؟", "Does the monthly subscription renew automatically?")}
            a={t("لا، ليس بعد. التجديد التلقائي والإلغاء من الحساب غير متاحين حالياً. للاشتراك أو الإلغاء تواصل معنا عبر support@wakeelypro.ae.", "Not yet. Automatic renewal and cancelling from your account are not available at the moment. To subscribe or cancel, contact support@wakeelypro.ae.")}
          />
          <FaqItem
            q={t("ما هي طرق الدفع المتاحة؟", "What payment methods are accepted?")}
            a={t("ندعم بوابات دفع محلية بالبطاقة بالدرهم الإماراتي، أو التحويل البنكي الإماراتي. تُؤكَّد مدفوعات البوابة آلياً، والتحويلات يدوياً خلال 24 ساعة.", "We accept local UAE card gateways in AED, or UAE bank transfer. Gateway payments confirm automatically; transfers are verified manually within 24 hours.")}
          />
          <FaqItem
            q={t("كيف تُعالَج وثائقي؟", "How are my documents processed?")}
            a={t("قد تُعالَج الوثيقة بواسطة مزوّد ذكاء اصطناعي خارجي (Google Gemini) وبموافقتك الصريحة فقط. راجع سياسة الخصوصية للتفاصيل.", "A document may be processed by a third-party AI provider (Google Gemini) and only with your explicit consent. See the privacy policy for details.")}
          />
        </div>
      </div>
    </div>
  );
}

function PlanCard({
  name,
  icon,
  price,
  suffix,
  desc,
  features,
  notIncluded,
  comingSoon,
  comingSoonLabel,
  cta,
  ctaHref,
  popular,
  popularBadge,
}: {
  name: string;
  icon: React.ReactNode;
  price: string;
  suffix: string;
  desc: string;
  features: string[];
  notIncluded?: string[];
  comingSoon?: string[];
  comingSoonLabel: string;
  cta: string;
  ctaHref: string;
  popular?: boolean;
  popularBadge?: string;
}) {
  return (
    <Card className={popular ? "ring-2 ring-brand-600 shadow-lg" : ""}>
      {popular && popularBadge && (
        <div className="rounded-t-2xl bg-gradient-to-l from-brand-600 to-accent-500 px-5 py-2 text-center text-xs font-bold text-white">
          {popularBadge}
        </div>
      )}
      <CardBody>
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
            {icon}
          </div>
          <h3 className="text-lg font-bold text-ink-900">{name}</h3>
        </div>
        <div className="mt-4 flex items-baseline gap-1">
          <span className="text-3xl font-extrabold text-ink-900">{price}</span>
          <span className="text-sm text-ink-500">{suffix}</span>
        </div>
        <p className="mt-2 text-sm text-ink-600">{desc}</p>
        <ul className="mt-4 space-y-2">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-ink-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {f}
            </li>
          ))}
          {notIncluded?.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-ink-400">
              <X className="mt-0.5 h-4 w-4 shrink-0" />
              {f}
            </li>
          ))}
          {comingSoon?.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-ink-400">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{f} <span className="text-xs text-ink-400">({comingSoonLabel})</span></span>
            </li>
          ))}
        </ul>
        <Link href={ctaHref} className="mt-6 block">
          <Button className="w-full" variant={popular ? "default" : "outline"} size="lg">
            {cta}
          </Button>
        </Link>
      </CardBody>
    </Card>
  );
}

function LawyerPlan({
  name,
  price,
  desc,
  features,
  comingSoon,
  popular,
  popularBadge,
  perMonthLabel,
  comingSoonLabel,
}: {
  name: string;
  price: string;
  desc: string;
  features: string[];
  comingSoon?: string[];
  comingSoonLabel: string;
  popular?: boolean;
  popularBadge?: string;
  perMonthLabel?: string;
}) {
  return (
    <Card className={popular ? "ring-2 ring-brand-600" : ""}>
      <CardHeader
        icon={<Briefcase className="h-5 w-5" />}
        title={name}
        action={popular && popularBadge ? <Badge tone="info">{popularBadge}</Badge> : null}
      />
      <CardBody>
        <div className="text-2xl font-extrabold text-ink-900">
          {price}
          {price !== "تواصل معنا" && price !== "Contact us" && perMonthLabel && (
            <span className="ms-1 text-sm font-normal text-ink-500">{perMonthLabel}</span>
          )}
        </div>
        <p className="mt-1 text-sm text-ink-600">{desc}</p>
        <ul className="mt-4 space-y-2">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-ink-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              {f}
            </li>
          ))}
          {comingSoon?.map((f) => (
            <li key={f} className="flex items-start gap-2 text-sm text-ink-400">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{f} <span className="text-xs text-ink-400">({comingSoonLabel})</span></span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  return (
    <div className="rounded-2xl border border-ink-200 bg-white p-5">
      <h3 className="text-sm font-semibold text-ink-900">{q}</h3>
      <p className="mt-2 text-sm leading-7 text-ink-600">{a}</p>
    </div>
  );
}
