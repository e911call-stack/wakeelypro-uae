import Link from "next/link";
import {cookies} from "next/headers";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button, buttonVariants} from "@/components/ui/button";
import {Alert} from "@/components/ui/alert";
import {ArrowLeft, Clock, Globe2, Building2, FileSignature, Users, Gavel, Briefcase, FileText, IdCard, Sparkles, MessageCircle, Mail, MapPin, Landmark, Wallet, ExternalLink, FileCheck2, ListChecks} from "lucide-react";
import type {Metadata} from "next";
import {EXPAT_SERVICES, EXPAT_SERVICE_CATEGORIES, EXPAT_INTENTS, REMOTE_ELIGIBILITY_LABELS, type ExpatServiceCategory} from "@/lib/expat-services-data";

export const metadata: Metadata = {
  title: "خدمات المغتربين القانونية | Legal Services for Expats",
  description:
    "أنجز معاملاتك القانونية في الإمارات وأنت في الخارج — بيع عقار، إصدار وكالة، حصر إرث، تأسيس شركة، وتصديق مستندات، عبر محامين إماراتيين مرخّصين.",
};

const SUPPORT_EMAIL = "wakeelypro@gmail.com";

const CATEGORY_ICONS: Record<ExpatServiceCategory, typeof Building2> = {
  property: Building2,
  poa: FileSignature,
  inheritance: Users,
  litigation: Gavel,
  company: Briefcase,
  document: FileText,
  civil_status: IdCard,
};

const HOW_IT_WORKS: { titleAr: string; titleEn: string; descAr: string; descEn: string }[] = [
  {
    titleAr: "أخبرنا عن معاملتك",
    titleEn: "Tell us about your matter",
    descAr: "اختر الخدمة أو أرسل تفاصيل حالتك عبر البريد الإلكتروني. لا يلزمك حساب ولا حضور.",
    descEn: "Pick a service or send your case details by email. No account or attendance required.",
  },
  {
    titleAr: "مطابقة محامٍ مرخّص",
    titleEn: "Matched with a licensed lawyer",
    descAr: "نرشّح لك محامياً موثّقاً مختصاً بالمعاملة وموقعها الجغرافي داخل الإمارات.",
    descEn: "We propose a verified lawyer specialized in the matter and its location inside UAE.",
  },
  {
    titleAr: "تجهيز الوكالة / التوكيل",
    titleEn: "Preparing your power of attorney",
    descAr: "نوضح لك المسار الدقيق: كاتب عدل، سفارة/قنصلية إماراتية، أو توثيق محلي ثم تصديق.",
    descEn: "We tell you the exact path: notary, UAE embassy/consulate, or local notarization then authentication.",
  },
  {
    titleAr: "رفع المستندات ومتابعة القضية",
    titleEn: "Upload documents and track the case",
    descAr: "ارفع ما بحوزتك من مستندات وابقَ على اطلاع بالخطوات المنجزة والمتبقية.",
    descEn: "Upload the documents you hold and follow which steps are done and which remain.",
  },
  {
    titleAr: "نوثّق الخطوات الحساسة",
    titleEn: "We flag the sensitive steps",
    descAr: "قبل أن تبدأ، نوضح بدقة أي خطوة تحتاج حضورك شخصياً أو تصديقاً قنصلياً.",
    descEn: "Before you start, we tell you exactly which step needs your personal attendance or consular authentication.",
  },
  {
    titleAr: "إنهاء المعاملة وإشعارك",
    titleEn: "Completion and notification",
    descAr: "تُنجَز الإجراءات لدى الجهة الرسمية وتصلك المستندات النهائية.",
    descEn: "The procedures are completed with the official body and the final documents reach you.",
  },
];

const REMOTE_MECHANISMS: {
  icon: typeof FileSignature;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
}[] = [
  {
    icon: FileSignature,
    titleAr: "وكالة / توكيل رسمي موثّق",
    titleEn: "Notarized official power of attorney",
    descAr:
      "تُصدر الوكالة لدى كاتب عدل داخل الإمارات، أو عبر سفارة/قنصلية إماراتية في بلد إقامتك، أو بتوثيق محلي ثم تصديق من وزارة الخارجية الإماراتية.",
    descEn:
      "The POA is issued before a notary in UAE, via a UAE embassy/consulate where you reside, or through local notarization followed by authentication from the UAE Ministry of Foreign Affairs.",
  },
  {
    icon: FileCheck2,
    titleAr: "تصديق المستندات",
    titleEn: "Document authentication",
    descAr:
      "نرشدك لتسلسل التصديق الصحيح (الجهة المحلية ← الخارجية الإماراتية ← السفارة) حتى تُقبل مستنداتك دون رفض أو إعادة.",
    descEn:
      "We guide the correct authentication chain (local authority → UAE MFA → embassy) so your documents are accepted the first time.",
  },
  {
    icon: Landmark,
    titleAr: "التقديم ودفع الرسوم الحكومية مباشرة",
    titleEn: "Direct filing and government fee payment",
    descAr:
      "يقدّم المحامي المعاملة للجهة الرسمية مباشرة، وتُدفع الرسوم الحكومية للدائرة نفسها — لا تمر عبر المنصة.",
    descEn:
      "The lawyer files directly with the official body, and government fees are paid to that body itself — they do not pass through the platform.",
  },
  {
    icon: MapPin,
    titleAr: "حضور ميداني عبر المحامي المكلّف",
    titleEn: "On-the-ground representation",
    descAr:
      "أي خطوة تستلزم حضوراً شخصياً لدوائر مثل الأراضي أو الأحوال المدنية يتولاها المحامي بموجب التوكيل.",
    descEn:
      "Any step that requires appearance at bodies like the Land or Civil Status departments is handled by the lawyer under the mandate.",
  },
];

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value === "en" ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export default async function ExpatsPage() {
  const locale = await getLocale();
  const t = (ar: string, en: string) => (locale === "ar" ? ar : en);


  const categoryOrder: ExpatServiceCategory[] = [
    "property",
    "poa",
    "inheritance",
    "litigation",
    "company",
    "document",
    "civil_status",
  ];

  return (
    <div className="container-page py-10 lg:py-12">
      <div className="mx-auto max-w-5xl">
        {/* Hero */}
        <div className="mb-8 text-center">
          <Badge tone="info" icon={<Globe2 className="h-3.5 w-3.5" />}>
            {t("للمغتربين الإماراتيين والأجانب", "For UAE expats & foreign nationals")}
          </Badge>
          <h1 className="mt-3 text-3xl font-extrabold text-ink-900 sm:text-4xl">
            {t("خدمات المغتربين القانونية", "Legal Services for Expats")}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base text-ink-600">
            {t(
              "أنجز معاملاتك القانونية في الإمارات وأنت خارج البلد — بيع عقار، إصدار وكالة، حصر إرث، تأسيس شركة، وتصديق مستندات. نوضح لك بدقة أي خطوة تحتاج حضورك الشخصي وأيها يمكن إنجازها عن بُعد، مع محامين إماراتيين مرخّصين ومستقلين.",
              "Handle your legal matters in UAE while you're abroad — selling property, issuing a POA, opening an estate, forming a company, or certifying documents. We show you exactly which steps need your personal attendance and which can be done remotely, through independent, licensed UAE lawyers.",
            )}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <a href="#services" className={buttonVariants({ size: "lg", variant: "outline" })}>
              <ArrowLeft className="h-4 w-4" />
              {t("تصفّح الخدمات", "Browse services")}
            </a>
          </div>
        </div>

        {/* Legal disclaimer, matching the reference design */}
        <Alert variant="info" className="mb-8">
          <div className="text-xs leading-relaxed">
            <strong>{t("تنبيه قانوني: ", "Legal notice: ")}</strong>
            {t(
              "هذه المنصة تقنية وليست مكتب محاماة، ولا تمارس مهنة المحاماة أو تقدم استشارات قانونية. يتم تقديم الخدمات القانونية حصراً من خلال محامين مستقلين مرخّصين. الذكاء الاصطناعي في المنصة أداة تقنية مساعدة وليس بديلاً عن المحامي.",
              "This is a technology platform, not a law firm, and does not practice law or provide legal advice. Legal services are delivered exclusively by independent, licensed lawyers. Any AI on the platform is a supporting technical tool, not a substitute for a lawyer.",
            )}
          </div>
        </Alert>

        {/* Contact from abroad — async, timezone-aware */}
        <Card id="contact" className="mb-10 border-brand-200 bg-brand-50/50">
          <CardBody>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-ink-900">
                    {t("تواصل معنا من أي مكان", "Reach us from anywhere")}
                  </h2>
                  <p className="mt-1 max-w-md text-sm text-ink-600">
                    {t(
                      "اكتب لنا في أي وقت — فريقنا في دبي يرد خلال ساعات العمل، ورسائل خارج الدوام تُعالج صباح اليوم التالي.",
                      "Write to us any time — our team in Dubai replies during business hours, and after-hours messages are handled the next morning.",
                    )}
                  </p>
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-ink-500">
                    <Clock className="h-3.5 w-3.5" />
                    {t(
                      "ساعات عمل الإمارات (GMT+3): الاثنين–الجمعة، 9 ص – 6 م",
                      "UAE business hours (GMT+3): Mon–Fri, 9am – 6pm",
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:shrink-0">
                <a href={`mailto:${SUPPORT_EMAIL}`}>
                  <Button variant="outline" className="w-full" icon={<Mail className="h-4 w-4" />}>
                    {SUPPORT_EMAIL}
                  </Button>
                </a>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Service catalog */}
        <div id="services" className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink-900">
            {t("الخدمات المتاحة", "Available services")}
          </h2>
          <Badge tone="neutral">
            {t(`${EXPAT_SERVICES.length} خدمة متاحة`, `${EXPAT_SERVICES.length} services available`)}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {EXPAT_SERVICES.map((svc) => {
            const Icon = CATEGORY_ICONS[svc.category];
            const eligibility = REMOTE_ELIGIBILITY_LABELS[svc.remoteEligibility];
            return (
              <Card key={svc.slug} className="flex flex-col">
                <CardBody className="flex flex-1 flex-col">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                        <Icon className="h-4 w-4" />
                      </div>
                      <Badge tone={svc.remoteEligibility === "fully_remote" ? "success" : "warning"}>
                        {locale === "ar" ? eligibility.ar : eligibility.en}
                      </Badge>
                    </div>
                    <div className="text-end">
                      <div className="mt-0.5 text-xs text-ink-500">
                        <Clock className="inline h-3 w-3" />{" "}
                        {t(`${svc.estimatedDays} يوم`, `${svc.estimatedDays} days`)}
                      </div>
                    </div>
                  </div>

                  <h3 className="text-lg font-bold text-ink-900">
                    {locale === "ar" ? svc.nameAr : svc.nameEn}
                  </h3>
                  <p className="mt-1 text-sm text-ink-600">
                    {locale === "ar" ? svc.taglineAr : svc.taglineEn}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink-100 pt-3 text-[11px] text-ink-500">
                    <span>{t("الأتعاب تُحدَّد بعد طلب الاستشارة", "Fees are confirmed after you request a consultation")}</span>
                  </div>

                  <div className="mt-4 flex-1" />
                  <Link href={`/expats/${svc.slug}`}>
                    <Button variant="outline" className="w-full" icon={<ArrowLeft className="h-4 w-4" />}>
                      {t("التفاصيل", "Details")}
                    </Button>
                  </Link>
                </CardBody>
              </Card>
            );
          })}
        </div>

        {/* How it works from abroad */}
        <div className="mt-12">
          <div className="mb-4 flex items-center gap-2">
            <ListChecks className="h-5 w-5 text-brand-600" />
            <h2 className="text-lg font-bold text-ink-900">
              {t("كيف تُنجز معاملتك من الخارج؟", "How your matter gets done from abroad")}
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {HOW_IT_WORKS.map((step, i) => (
              <Card key={i}>
                <CardBody>
                  <div className="mb-2 flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="font-semibold text-ink-900">
                      {locale === "ar" ? step.titleAr : step.titleEn}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-ink-600">
                    {locale === "ar" ? step.descAr : step.descEn}
                  </p>
                </CardBody>
              </Card>
            ))}
          </div>
        </div>

        {/* Remote execution mechanisms */}
        <Card className="mt-12">
          <CardHeader
            title={t("كيف ننفّذ الإجراءات عن بُعد؟", "How do we execute procedures remotely?")}
            description={t(
              "الآليات الرسمية التي تُمكّن المحامي من إتمام معاملتك دون حضورك الشخصي.",
              "The official mechanisms that let the lawyer complete your matter without your personal attendance.",
            )}
            icon={<Globe2 className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {REMOTE_MECHANISMS.map((m, i) => {
                const MIcon = m.icon;
                return (
                  <div key={i} className="flex items-start gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                      <MIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-ink-900">
                        {locale === "ar" ? m.titleAr : m.titleEn}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-ink-600">
                        {locale === "ar" ? m.descAr : m.descEn}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            <Alert variant="warning" className="mt-5">
              <div className="text-xs">
                {t(
                  "قبل البدء نوضح لك أي خطوة تستلزم حضورك الشخصي أو تصديقاً قنصلياً — لا مفاجآت لاحقاً.",
                  "Before starting, we tell you which steps require your personal attendance or consular authentication — no surprises later.",
                )}
              </div>
            </Alert>
          </CardBody>
        </Card>

        {/* Payment methods & refund */}
        <Card className="mt-12">
          <CardHeader
            title={t("الدفع وسياسة الاسترداد", "Payment & refund policy")}
            icon={<Wallet className="h-4 w-4 text-brand-600" />}
          />
          <CardBody>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <div className="mb-2 text-sm font-semibold text-ink-900">
                  {t("طرق الدفع", "Payment methods")}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="info" icon={<Wallet className="h-3.5 w-3.5" />}>
                    {t("بطاقة — بوابة دفع محلية (AED)", "Card — local gateway (AED)")}
                  </Badge>
                  <Badge tone="neutral">
                    {t("تحويل بنكي إماراتي", "UAE bank transfer")}
                  </Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">
                  {t(
                    "تُدفع رسوم المحامي والمنصة عبر بوابة دفع إلكترونية محلية بالبطاقة (درهم إماراتي) أو بتحويل بنكي إماراتي. أما الرسوم الحكومية فتُدفع مباشرة للجهة الرسمية ولا تمر عبر المنصة. لترتيب الدفع من خارج الإمارات، تواصل معنا عبر البريد الإلكتروني.",
                    "Lawyer and platform fees are paid via a local UAE card gateway in AED, or by UAE bank transfer. Government fees are paid directly to the official body and do not pass through the platform. To arrange payment from outside the UAE, contact us by email.",
                  )}
                </p>
              </div>
              <div>
                <div className="mb-2 text-sm font-semibold text-ink-900">
                  {t("سياسة الاسترداد", "Refund policy")}
                </div>
                <p className="text-sm leading-relaxed text-ink-600">
                  {t(
                    "الرسوم غير قابلة للاسترداد. تُعرض الرسوم بوضوح قبل أي عملية دفع.",
                    "Fees are non-refundable. Fees are shown clearly before any payment.",
                  )}
                </p>
                <Link
                  href="/legal/terms"
                  className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline"
                >
                  {t("اقرأ الشروط والأحكام", "Read the terms")}
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* "What do you want to accomplish?" intent shortcuts */}
        <div className="mt-12">
          <h2 className="text-lg font-bold text-ink-900">
            {t("ماذا تريد أن تنجز في الإمارات؟", "What do you want to accomplish in UAE?")}
          </h2>
          <p className="mt-1 text-sm text-ink-600">
            {t(
              "اختر ما يصف حالتك — سنوجهك مباشرة للخدمة المناسبة.",
              "Pick what describes your situation — we'll point you straight to the right service.",
            )}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {categoryOrder.map((cat) => {
              const Icon = CATEGORY_ICONS[cat];
              const label = EXPAT_SERVICE_CATEGORIES[cat];
              const intents = EXPAT_INTENTS[cat];
              return (
                <Card key={cat}>
                  <CardBody>
                    <div className="mb-2 flex items-center gap-2">
                      <div className="grid h-8 w-8 place-items-center rounded-lg bg-ink-100 text-ink-700">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-semibold text-ink-900">
                        {locale === "ar" ? label.ar : label.en}
                      </span>
                    </div>
                    <ul className="space-y-1">
                      {intents.map((intent, i) => (
                        <li key={i}>
                          <Link
                            href={`/expats/${intent.slug}`}
                            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-ink-700 hover:bg-ink-50 hover:text-brand-700"
                          >
                            <ArrowLeft className="h-3.5 w-3.5 text-ink-400" />
                            {locale === "ar" ? intent.textAr : intent.textEn}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        </div>

        {/* AI intake CTA */}
        <Card className="mt-10 border-brand-200 bg-brand-50/60">
          <CardBody className="flex flex-col items-center gap-3 py-8 text-center sm:flex-row sm:justify-between sm:text-start">
            <div>
              <div className="flex items-center justify-center gap-2 sm:justify-start">
                <Sparkles className="h-4 w-4 text-brand-700" />
                <span className="text-sm font-semibold text-brand-800">
                  {t("توجيه قانوني ذكي", "Smart legal guidance")}
                </span>
              </div>
              <p className="mt-1 max-w-md text-sm text-ink-700">
                {t(
                  "غير متأكد من الخدمة المناسبة؟ أخبرنا عن وضعك وما تحتاج إنجازه في الإمارات، وسنقترح عليك الخطوة التالية.",
                  "Not sure which service fits? Tell us about your situation and what you need to accomplish in UAE, and we'll suggest the next step.",
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/request-service?ref=expat-general&title=${encodeURIComponent(t("طلب استشارة أولية", "Initial consultation request"))}`}>
                <Button size="lg" icon={<Sparkles className="h-4 w-4" />}>
                  {t("اطلب استشارة أولية", "Request an initial consultation")}
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
