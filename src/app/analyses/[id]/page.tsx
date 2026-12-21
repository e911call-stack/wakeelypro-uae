import {cookies} from "next/headers";
import {notFound, redirect} from "next/navigation";
import Link from "next/link";
import {mockAnalyses} from "@/lib/mock-data";
import {getAnalysisById, getConsultationsByAnalysis} from "@/lib/data";
import {getServerSession} from "@/lib/session-server";
import {canAccessAnalysis} from "@/lib/analysis-access";
import type {Analysis, Consultation} from "@/lib/types";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Alert} from "@/components/ui/alert";
import {Button} from "@/components/ui/button";
import {Accordion} from "@/components/ui/accordion";
import {LawyerScoreGauge} from "@/components/lawyer-score-gauge";
import {ConsultButton} from "./consult-button";
import {LAWYER_REVIEW_ADDON_ENABLED} from "@/lib/compliance-flags";
import {DownloadPdfButton} from "./download-pdf-button";
import {CheckCircle2, FileText, Gavel, Sparkles, ArrowLeft, ShieldCheck, Scale, Bot} from "lucide-react";
import {AiUsageNotice} from "@/components/ai-usage-notice";
import {CONSULTATION_PRICE} from "@/lib/payments/shared";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function AnalysisPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  const { id } = await params;

  // ── Access control ────────────────────────────────────────────────────
  // Two kinds of analysis can reach this page:
  //  1. Illustrative SAMPLES (ids a1/a2/a3 from the public /analyses gallery).
  //     These are marketing examples, public by design, and clearly labelled.
  //  2. A real user's saved analysis. These may contain a person's lease,
  //     employment notice or other private details, so the viewer must be
  //     signed in AND be the owner, an admin, or the assigned lawyer.
  //     Anyone else gets a 404 (never a 403) so existence isn't confirmed.
  const sample = mockAnalyses.find((a) => a.id === id) ?? null;
  const isSample = sample !== null;
  let analysis: Analysis | null = sample;

  if (!isSample) {
    const session = await getServerSession();
    if (!session) {
      redirect(`/auth/login?redirect=${encodeURIComponent(`/analyses/${id}`)}`);
    }
    const found = await getAnalysisById(id);
    if (!found) notFound();
    const allowed = await canAccessAnalysis(session.id, session.role, found);
    if (!allowed) notFound();
    analysis = found;
  }
  if (!analysis) notFound();

  // Check for completed consultations (paid attorney review). Not applicable
  // to samples, which have no consultations.
  let hasCompletedConsultation = false;
  let consultations: Consultation[] = [];
  if (!isSample && process.env.DATABASE_URL) {
    try {
      consultations = await getConsultationsByAnalysis(id);
      hasCompletedConsultation = consultations.some((c) => c.status === "COMPLETED");
    } catch {}
  }

  // No lawyer reviews or approves AI answers, so a "reviewed" badge is never shown.
  const showReviewedBadge = false;

  // A sample analysis must not be attached to a real consultation or inquiry.
  const fromAnalysisParam = isSample ? "" : `&fromAnalysis=${analysis.id}`;

  return (
    <div className="container-page max-w-5xl py-10">
      <Link
        href={isSample ? "/analyses" : "/dashboard"}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
      >
        <ArrowLeft className="h-3.5 w-3.5 flip-rtl" />
        {isSample
          ? t("العودة إلى النماذج", "Back to samples")
          : t("العودة إلى لوحة التحكم", "Back to dashboard")}
      </Link>

      {isSample && (
        <Alert
          variant="warning"
          className="mb-6"
          title={t("نموذج توضيحي", "Illustrative sample")}
        >
          <p className="text-sm leading-7">
            {t(
              "هذا مثال توضيحي لشكل التحليل، وليس تحليلاً لوثيقتك ولا استشارة قانونية. ارفع وثيقتك للحصول على تحليل خاص بك.",
              "This is an illustrative example of what an analysis looks like. It is not an analysis of your document and not legal advice. Upload your own document to get a personal analysis.",
            )}
          </p>
          <Link href="/intake" className="mt-2 inline-block text-sm font-semibold underline">
            {t("حلّل وثيقتك", "Analyze your document")}
          </Link>
        </Alert>
      )}

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {isSample ? (
              <Badge tone="warning" icon={<Sparkles className="h-3.5 w-3.5" />}>
                {t("نموذج توضيحي", "Illustrative sample")}
              </Badge>
            ) : showReviewedBadge ? (
              <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                {t("مراجَع من محامٍ", "Lawyer reviewed")}
              </Badge>
            ) : (
              <Badge tone="neutral" icon={<Bot className="h-3.5 w-3.5" />}>
                {t("تم إنشاؤه بواسطة الذكاء الاصطناعي", "AI-generated")}
              </Badge>
            )}
            <Badge tone="info">{documentTypeLabel(analysis.documentType, locale)}</Badge>
          </div>
          <h1 className="mt-2 text-xl font-extrabold text-ink-900 sm:text-2xl">
            {analysis.documentTitle}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {t("تم إنشاؤه في", "Created")} {new Date(analysis.createdAt).toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US", { dateStyle: "long" })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {LAWYER_REVIEW_ADDON_ENABLED && !isSample && !hasCompletedConsultation && (
            <ConsultButton analysisId={id} />
          )}
          <DownloadPdfButton analysis={analysis} />
          <Link href={`/lawyers?docType=${analysis.documentType}${fromAnalysisParam}`}>
            <Button size="sm" iconEnd={<ArrowLeft className="h-3.5 w-3.5" />}>
              {t("تصفّح دليل المحامين المرخصين", "Browse the directory of licensed lawyers")}
            </Button>
          </Link>
        </div>
      </div>

      {/* Completed consultation notes */}
      {hasCompletedConsultation && consultations.filter(c => c.status === "COMPLETED").map((c) => (
        <Alert key={c.id} variant="success" className="mb-6" title={t("مراجعة محامٍ", "Lawyer review")}>
          <Link href={`/consultations/${c.id}`} className="text-sm underline">
            {c.attorneyNotes ? t("عرض ملاحظات المحامي", "View attorney notes") : t("عرض تفاصيل المراجعة", "View review details")}
          </Link>
        </Alert>
      ))}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              icon={<FileText className="h-5 w-5" />}
              title={t("الملخص", "Summary")}
              description={t("فهم سريع لوثيقتك", "Quick understanding of your document")}
            />
            <CardBody>
              <p className="text-base leading-8 text-ink-800">{analysis.summary}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              icon={<Sparkles className="h-5 w-5" />}
              title={t("التفاصيل الكاملة", "Full details")}
              description={t("اضغط على كل قسم للتوسع", "Click each section to expand")}
            />
            <div className="p-5">
              <Accordion
                defaultOpen={0}
                items={[
                  {
                    id: "rights",
                    title: `${t("حقوقك", "Your rights")} (${analysis.rights.length})`,
                    badge: <Badge tone="success">{t("حقوق", "Rights")}</Badge>,
                    content: (
                      <ul className="space-y-2.5">
                        {analysis.rights.map((r, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-sm text-ink-800">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            {r}
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    id: "obligations",
                    title: `${t("التزاماتك", "Your obligations")} (${analysis.obligations.length})`,
                    badge: <Badge tone="info">{t("التزامات", "Obligations")}</Badge>,
                    content: (
                      <ul className="space-y-2.5">
                        {analysis.obligations.map((o, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-sm text-ink-800">
                            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-100 text-[10px] font-bold text-brand-700">
                              {i + 1}
                            </span>
                            {o}
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    id: "risks",
                    title: `${t("المخاطر", "Risks")} (${analysis.risks.length})`,
                    badge: <Badge tone="danger">{t("مخاطر", "Risks")}</Badge>,
                    content: (
                      <ul className="space-y-3">
                        {analysis.risks.map((r, i) => (
                          <li key={i} className="rounded-xl border border-ink-200 bg-white p-3">
                            <div className="flex items-center gap-2">
                              <Badge tone={r.severity === "high" ? "danger" : r.severity === "medium" ? "warning" : "neutral"}>
                                {r.severity === "high" ? t("مرتفع", "High") : r.severity === "medium" ? t("متوسط", "Medium") : t("منخفض", "Low")}
                              </Badge>
                            </div>
                            <p className="mt-2 text-sm text-ink-800">{r.text}</p>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    id: "sources",
                    title: `${t("المراجع القانونية", "Legal sources")} (${analysis.sources.length})`,
                    badge: <Badge tone="info">{t("قانون إماراتي", "UAE law")}</Badge>,
                    content: (
                      <ul className="space-y-3">
                        {analysis.sources.map((s, i) => (
                          <li key={i} className="rounded-xl border border-brand-200 bg-brand-50/40 p-3">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-semibold text-ink-900">{s.lawName}</span>
                              {s.articleNumber && <Badge tone="info">{s.articleNumber}</Badge>}
                            </div>
                            <p className="mt-1.5 text-xs leading-6 text-ink-600">{s.excerpt}</p>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader
              icon={<Gavel className="h-5 w-5" />}
              title={t("خطوات تالية عامة", "General next steps")}
              description={t("تصرف بثقة بناءً على تحليل وثيقتك", "Act confidently based on your document analysis")}
            />
            <CardBody className="space-y-3">
              {analysis.nextSteps.map((step, i) => (
                <div key={i} className="flex items-start gap-3 rounded-xl border border-ink-200 bg-white p-4">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">
                    {i + 1}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-ink-900">{step.title}</h4>
                      {step.isPaid && <Badge tone="info">{t("قد يلزم الرجوع إلى محامٍ", "A lawyer may be needed")}</Badge>}
                    </div>
                    <p className="mt-1 text-sm leading-7 text-ink-600">{step.description}</p>
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader icon={<ShieldCheck className="h-5 w-5" />} title={t("مؤشر معلوماتي: الحاجة إلى محامٍ", "Informational indicator: need for a lawyer")} />
            <CardBody>
              <LawyerScoreGauge score={analysis.lawyerScore} />
              <p className="mt-4 text-sm leading-7 text-ink-700">{analysis.lawyerReason}</p>
              <div className="mt-4">
                <Link href={`/lawyers?docType=${analysis.documentType}${fromAnalysisParam}`}>
                  <Button className="w-full" iconEnd={<ArrowLeft className="h-3.5 w-3.5" />}>
                    {t("تصفّح دليل المحامين المرخصين", "Browse the directory of licensed lawyers")}
                  </Button>
                </Link>
              </div>
            </CardBody>
          </Card>

          {LAWYER_REVIEW_ADDON_ENABLED && !isSample && !hasCompletedConsultation && (
            <Card>
              <CardHeader
                icon={<Scale className="h-5 w-5" />}
                title={t("مراجعة محامٍ", "Lawyer review")}
                description={t("احصل على مراجعة من محامٍ مرخص لهذا التحليل", "Get a licensed lawyer review for this analysis")}
              />
              <CardBody>
                <p className="mb-4 text-sm leading-7 text-ink-600">
                  {t("يمكنك طلب مراجعة هذا التحليل من قبل محامٍ مرخص. سيراجع المحامي التحليل ويقدم ملاحظاته المكتوبة.", "You can request this analysis to be reviewed by a licensed lawyer. The lawyer will review the analysis and provide written feedback.")}
                </p>
                <div className="mb-4 rounded-xl bg-brand-50 p-4 text-center">
                  <span className="text-2xl font-extrabold text-brand-700">{CONSULTATION_PRICE}</span>
                  <span className="me-1 text-sm text-ink-600">{t("درهم / لكل استشارة", "AED / per consultation")}</span>
                </div>
                <ConsultButton analysisId={id} variant="primary" className="w-full" />
              </CardBody>
            </Card>
          )}


          <AiUsageNotice />
        </div>
      </div>
    </div>
  );
}

function documentTypeLabel(dt: string, locale: string) {
  const arLabels: Record<string, string> = {
    rental: "عقد إيجار",
    employment: "قانون العمل",
    traffic: "مخالفة مرورية",
    consumer: "حماية المستهلك",
    general: "وثيقة عامة",
  };
  const enLabels: Record<string, string> = {
    rental: "Rental contract",
    employment: "Labor law",
    traffic: "Traffic violation",
    consumer: "Consumer protection",
    general: "General document",
  };
  const map = locale === "ar" ? arLabels : enLabels;
  return map[dt] ?? (locale === "ar" ? "وثيقة" : "Document");
}
