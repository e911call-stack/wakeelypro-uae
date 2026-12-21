import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { AdminActionButton } from "@/components/admin/action-button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, Stethoscope, User, FileText, CreditCard, CheckCircle2 } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyConsultationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const consult = await prisma.consultation.findFirst({ where: { id, lawyerId }, include: { user: { select: { name: true, email: true } }, analysis: { select: { id: true, documentTitle: true, summary: true } }, payment: { select: { id: true, amount: true, status: true } } } });
  if (!consult) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const canComplete = consult.status === "ASSIGNED" || consult.status === "PAID";

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/attorney/consultations" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><BackIcon className="h-3.5 w-3.5" />{t("العودة للاستشارات", "Back to Consultations")}</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3"><div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Stethoscope className="h-6 w-6" /></div><div><h1 className="text-xl font-extrabold text-ink-900">{t("استشارة", "Consultation")}</h1><div className="mt-1 flex items-center gap-2"><Badge tone={consult.status === "COMPLETED" ? "success" : "warning"}>{consult.status}</Badge><span className="text-sm text-ink-500">{t("الجولة", "Round")} {consult.roundNumber}</span></div></div></div>
        {canComplete && <AdminActionButton href={`/api/attorney/consultations/${consult.id}/complete`} label={t("إكمال الاستشارة", "Complete Consultation")} variant="default" icon={<CheckCircle2 className="h-4 w-4" />} />}
      </div>
      {consult.question && <Card className="mb-4"><CardHeader title={t("سؤال العميل", "Client Question")} icon={<FileText className="h-5 w-5" />} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{consult.question}</p></CardBody></Card>}
      {consult.attorneyNotes && <Card className="mb-4"><CardHeader title={t("ملاحظاتك", "Your Notes")} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{consult.attorneyNotes}</p></CardBody></Card>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardHeader title={t("العميل", "Client")} icon={<User className="h-5 w-5" />} /><CardBody><Link href={`/attorney/clients/${consult.userId}`} className="font-semibold text-ink-900 hover:text-brand-700">{consult.user.name}</Link>{consult.user.email && <div className="text-sm text-ink-500">{consult.user.email}</div>}</CardBody></Card>
        {consult.analysis && <Card><CardHeader title={t("التحليل المرتبط", "Linked Analysis")} icon={<FileText className="h-5 w-5" />} /><CardBody><Link href={`/attorney/inquiries/${consult.analysis.id}`} className="font-semibold text-brand-700 hover:underline">{consult.analysis.documentTitle}</Link>{consult.analysis.summary && <p className="mt-1 text-xs text-ink-500">{consult.analysis.summary.slice(0, 100)}…</p>}</CardBody></Card>}
      </div>
      {consult.payment && <Card className="mt-4"><CardHeader title={t("الدفعة", "Payment")} icon={<CreditCard className="h-5 w-5" />} /><CardBody className="flex items-center justify-between"><span className="text-sm text-ink-600">{(consult.payment.amount / 100).toLocaleString(isAr ? "ar" : "en")} {t("درهم", "AED")}</span><Badge tone={consult.payment.status === "PAID" ? "success" : "danger"}>{consult.payment.status}</Badge></CardBody></Card>}
    </div>
  );
}
