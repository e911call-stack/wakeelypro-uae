import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, ArrowLeft, Calendar, User, Scale, CreditCard, FileText } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminAppointmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("appointments:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const appt = await prisma.appointment.findUnique({
    where: { id },
    include: { clientUser: { select: { name: true, email: true, phone: true } }, lawyer: { select: { id: true, user: { select: { name: true } } } }, payment: { select: { id: true, amount: true, status: true } } },
  });
  if (!appt) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const tone = (s: string) => s === "COMPLETED" ? "success" : s === "CANCELLED" || s === "NO_SHOW" ? "danger" : s === "CONFIRMED" ? "info" : "warning";

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/appointments" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للمواعيد", "Back to Appointments")}
      </Link>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Calendar className="h-6 w-6" /></div>
        <div>
          <h1 className="text-xl font-extrabold text-ink-900">{appt.startAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</h1>
          <div className="mt-1 flex items-center gap-2"><Badge tone={tone(appt.status) as any}>{appt.status}</Badge><span className="text-sm text-ink-500">{appt.startAt.toLocaleTimeString(isAr ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })}</span></div>
        </div>
      </div>
      {appt.description && (
        <Card className="mb-4"><CardHeader title={t("الوصف", "Description")} icon={<FileText className="h-5 w-5" />} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{appt.description}</p></CardBody></Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardHeader title={t("العميل", "Client")} icon={<User className="h-5 w-5" />} /><CardBody><Link href={`/admin/users/${appt.clientUserId}`} className="font-semibold text-ink-900 hover:text-brand-700">{appt.clientUser.name}</Link>{appt.clientUser.email && <div className="text-sm text-ink-500">{appt.clientUser.email}</div>}<div className="text-sm text-ink-500">{appt.clientUser.phone}</div></CardBody></Card>
        <Card><CardHeader title={t("المحامي", "Lawyer")} icon={<Scale className="h-5 w-5" />} /><CardBody>{appt.lawyer ? <Link href={`/admin/lawyers/${appt.lawyer.id}`} className="font-semibold text-ink-900 hover:text-brand-700">{appt.lawyer.user.name}</Link> : <span className="text-ink-400">—</span>}</CardBody></Card>
      </div>
      <Card className="mt-4"><CardBody>
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          {appt.matterType && <div><span className="text-xs text-ink-400">{t("النوع", "Type")}</span><div className="font-semibold"><Badge tone="info">{appt.matterType}</Badge></div></div>}
          {appt.city && <div><span className="text-xs text-ink-400">{t("المدينة", "City")}</span><div className="font-semibold text-ink-900">{appt.city}</div></div>}
          {appt.urgency && <div><span className="text-xs text-ink-400">{t("الإلحاح", "Urgency")}</span><div className="font-semibold text-ink-900">{appt.urgency}</div></div>}
          {appt.budget !== null && <div><span className="text-xs text-ink-400">{t("الميزانية", "Budget")}</span><div className="font-semibold text-ink-900">{appt.budget} {t("درهم", "AED")}</div></div>}
          {appt.paymentRef && <div><span className="text-xs text-ink-400">{t("مرجع Payment", "Payment Ref")}</span><div className="font-mono text-xs font-semibold text-ink-900">{appt.paymentRef}</div></div>}
        </div>
      </CardBody></Card>
      {appt.payment && (
        <Card className="mt-4"><CardHeader title={t("الدفعة", "Payment")} icon={<CreditCard className="h-5 w-5" />} /><CardBody className="flex items-center justify-between"><span className="text-sm text-ink-600">{(appt.payment.amount / 100).toLocaleString(isAr ? "ar" : "en")} {t("درهم", "AED")}</span><Badge tone={appt.payment.status === "PAID" ? "success" : "danger"}>{appt.payment.status}</Badge></CardBody></Card>
      )}
      {appt.attorneyNotes && (
        <Card className="mt-4"><CardHeader title={t("ملاحظات المحامي", "Attorney Notes")} /><CardBody><p className="whitespace-pre-wrap text-sm leading-7 text-ink-800">{appt.attorneyNotes}</p></CardBody></Card>
      )}
    </div>
  );
}
