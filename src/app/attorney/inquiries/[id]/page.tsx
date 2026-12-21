import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { getAttorneyInquiryById } from "@/lib/attorney/queries";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, Inbox, User, FileText, CheckCircle2, XCircle } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyInquiryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const inquiry = await getAttorneyInquiryById(lawyerId, id);
  if (!inquiry) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/attorney/inquiries" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للطلبات", "Back to Inquiries")}
      </Link>

      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg"><Inbox className="h-8 w-8" /></div>
          <div>
            <h1 className="text-xl font-extrabold text-ink-900">{inquiry.user?.name ?? t("طلب", "Inquiry")}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone="info">{inquiry.documentType}</Badge>
              <Badge tone={inquiry.status === "ACCEPTED" ? "success" : inquiry.status === "REJECTED" ? "danger" : "warning"}>{inquiry.status}</Badge>
              {inquiry.feeOffered && <Badge tone="neutral">{inquiry.feeOffered} {t("درهم", "AED")}</Badge>}
            </div>
          </div>
        </div>
        {inquiry.status === "PENDING" && (
          <div className="flex items-center gap-2">
            <AdminActionButton href={`/api/attorney/inquiries/${inquiry.id}/accept`} label={t("قبول", "Accept")} variant="default" icon={<CheckCircle2 className="h-4 w-4" />} />
            <AdminActionButton href={`/api/attorney/inquiries/${inquiry.id}/decline`} label={t("رفض", "Decline")} variant="destructive" icon={<XCircle className="h-4 w-4" />} requireReason reasonLabel={t("سبب الرفض:", "Reason for declining:")} />
          </div>
        )}
      </div>

      {/* Client message */}
      <Card className="mb-6">
        <CardHeader title={t("رسالة العميل", "Client Message")} icon={<FileText className="h-5 w-5" />} />
        <CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{inquiry.message}</p></CardBody>
      </Card>

      {/* Client info */}
      <Card className="mb-6">
        <CardHeader title={t("معلومات العميل", "Client Info")} icon={<User className="h-5 w-5" />} />
        <CardBody>
          <Link href={`/attorney/clients/${inquiry.userId}`} className="font-semibold text-ink-900 hover:text-brand-700">{inquiry.user?.name}</Link>
          {inquiry.user?.email && <div className="text-sm text-ink-500">{inquiry.user.email}</div>}
          {inquiry.user?.phone && <div className="text-sm text-ink-500">{inquiry.user.phone}</div>}
        </CardBody>
      </Card>

      {/* AI Analysis (if linked) */}
      {inquiry.analysis && (
        <Card className="mb-6 border-blue-200 bg-blue-50/30">
          <CardHeader title={t("تحليل الذكاء الاصطناعي", "AI Analysis")} description={t("مُولّد تلقائياً — ليس استشارة قانونية", "Auto-generated — not legal advice")} icon={<FileText className="h-5 w-5 text-blue-600" />} />
          <CardBody>
            <div className="space-y-3">
              <div><div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("العنوان", "Title")}</div><div className="text-sm font-semibold text-ink-900">{inquiry.analysis.documentTitle}</div></div>
              <div><div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("الملخص", "Summary")}</div><p className="text-sm leading-7 text-ink-800">{inquiry.analysis.summary}</p></div>
              {inquiry.analysis.rights && Array.isArray(inquiry.analysis.rights) && inquiry.analysis.rights.length > 0 && (
                <div><div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("الحقوق", "Rights")}</div><ul className="mt-1 space-y-1">{inquiry.analysis.rights.map((r: string, i: number) => <li key={i} className="flex items-start gap-2 text-sm text-ink-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{r}</li>)}</ul></div>
              )}
              <div className="flex items-center gap-2"><Badge tone={inquiry.analysis.lawyerScore === "HIGH" ? "danger" : inquiry.analysis.lawyerScore === "MEDIUM" ? "warning" : "success"}>{t("درجة المحامي", "Lawyer Score")}: {inquiry.analysis.lawyerScore}</Badge><span className="text-xs text-ink-500">{t("الثقة", "Confidence")}: {Math.round(inquiry.analysis.confidenceScore * 100)}%</span></div>
            </div>
          </CardBody>
        </Card>
      )}

      <Card><CardBody>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div><span className="text-xs text-ink-400">{t("تاريخ الطلب", "Created")}</span><div className="font-semibold text-ink-900">{inquiry.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>
          {inquiry.respondedAt && <div><span className="text-xs text-ink-400">{t("تاريخ الرد", "Responded")}</span><div className="font-semibold text-ink-900">{inquiry.respondedAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div></div>}
        </div>
      </CardBody></Card>
    </div>
  );
}
