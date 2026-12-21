import Link from "next/link";
import type {Metadata} from "next";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {getLawyerById, getAnalysisById} from "@/lib/data";
import type {Analysis} from "@/lib/types";
import {specialtyLabels, cityLabels} from "@/lib/mock-data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const lawyer = await getLawyerById(id);
  if (!lawyer) return {};
  const title = `${lawyer.name} — دليل المحامين المرخصين`;
  const description =
    "ملف في دليل المحامين المرخصين (تم التحقق من رقم العضوية في النقابة). الدليل لا يرتّب المحامين ولا يقيّمهم ولا يوصي بأي محامٍ.";
  return {
    title,
    description,
    alternates: { canonical: `/lawyers/${id}` },
    openGraph: { title, description, type: "profile" },
  };
}
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {HireForm} from "@/components/hire-form";
import {getServerSession} from "@/lib/session-server";
import {CheckCircle2, Gavel, MapPin, Globe2, ArrowLeft} from "lucide-react";
import {BookingWizardClientWrapper} from "@/components/booking-wizard-client-wrapper";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<string> {
  try {
    const c = await cookies();
    return c.get("NEXT_LOCALE")?.value ?? "ar";
  } catch {
    return "ar";
  }
}

export default async function LawyerProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fromAnalysis?: string; book?: string }>;
}) {
  const locale = await getLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  const { id } = await params;
  const { fromAnalysis, book } = await searchParams;
  const lawyer = await getLawyerById(id);
  const session = await getServerSession();
  if (!lawyer) notFound();

  // Attach the visitor's OWN saved analysis to the inquiry form. This used to
  // look only in the mock fixtures, so a real user's analysis was never
  // attached. Only the owner's analysis is ever loaded, and only when signed
  // in — a ?fromAnalysis= value belonging to someone else is silently ignored.
  let analysis: Analysis | null = null;
  if (fromAnalysis && session) {
    try {
      const found = await getAnalysisById(fromAnalysis);
      if (found && found.userId === session.id) analysis = found;
    } catch {
      analysis = null;
    }
  }

  return (
    <div className="container-page max-w-5xl py-10">
      <Link
        href="/lawyers"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
      >
        <ArrowLeft className="h-3.5 w-3.5 flip-rtl" />
        {t("العودة إلى الدليل", "Back to directory")}
      </Link>

      <Card>
        <CardBody>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold text-ink-900">{lawyer.name}</h1>
            {lawyer.verified && (
              <Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                {t("مرخّص - تم التحقق من رقم العضوية", "Licensed - Bar number verified")}
              </Badge>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-600">
            <span className="inline-flex items-center gap-1">
              <Gavel className="h-4 w-4" />
              {t("رقم العضوية في النقابة:", "Bar number:")} {lawyer.barNumber}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-4 w-4" />
              {lawyer.cities.map((c) => locale === "ar" ? cityLabels[c]?.ar ?? c : cityLabels[c]?.en ?? c).join(t("، ", ", "))}
            </span>
            <span className="inline-flex items-center gap-1">
              <Globe2 className="h-4 w-4" />
              {lawyer.languages.map((l) => (l === "ar" ? t("العربية", "Arabic") : "English")).join(t("، ", ", "))}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {lawyer.specialties.map((s) => (
              <Badge key={s} tone="info">
                {locale === "ar" ? specialtyLabels[s]?.ar ?? s : specialtyLabels[s]?.en ?? s}
              </Badge>
            ))}
          </div>
          <p className="mt-5 rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs leading-6 text-ink-600">
            {t(
              "الدليل مجاني للمحامين ويعرض المحامين دون ترتيب أو تقييم أو توصية. لا تُوصي المنصة بأي محامٍ ولا تتبنّاه، والاختيار والتواصل مسؤولية المستخدم.",
              "The directory is free for lawyers and lists them without ranking, rating or recommendation. WakeelyPro does not recommend or endorse any lawyer. You choose whom to contact.",
            )}
          </p>
        </CardBody>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6" id="contact">
          <Card>
            <CardHeader
              icon={<Gavel className="h-5 w-5" />}
              title={t("التواصل مع المحامي", "Contact the lawyer")}
              description={t("سيتم إرفاق تحليل وثيقتك تلقائياً", "Your document analysis will be attached automatically")}
            />
            <CardBody>
              <HireForm
                lawyerId={lawyer.id}
                lawyerName={lawyer.name}
                analysisContext={analysis ? {
                  id: analysis.id,
                  title: analysis.documentTitle,
                  summary: analysis.summary,
                } : null}
              />
            </CardBody>
          </Card>

          {book === "1" && (
            session ? (
              <div id="booking">
                <BookingWizardClientWrapper lawyerId={lawyer.id} lawyerName={lawyer.name} />
              </div>
            ) : (
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-center">
                <p className="text-sm font-semibold text-ink-900">
                  {t("يرجى تسجيل الدخول لحجز موعد", "Please log in to book an appointment")}
                </p>
                <a
                  href={`/auth/login?redirect=/lawyers/${lawyer.id}?book=1`}
                  className="mt-2 inline-block rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  {t("تسجيل الدخول", "Log in")}
                </a>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
