import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Alert} from "@/components/ui/alert";
import {formatDate} from "@/lib/utils";
import Link from "next/link";
import {Calendar, Clock, ArrowRight, ArrowLeft, MapPin, AlertCircle, Gavel, FileText, CreditCard, XCircle, MessageSquare} from "lucide-react";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  PENDING_PAYMENT: { ar: "بانتظار الدفع", en: "Pending payment", tone: "warning" },
  PAID: { ar: "مدفوع", en: "Paid", tone: "info" },
  CONFIRMED: { ar: "مؤكد", en: "Confirmed", tone: "info" },
  IN_PROGRESS: { ar: "قيد التنفيذ", en: "In progress", tone: "info" },
  COMPLETED: { ar: "مكتمل", en: "Completed", tone: "success" },
  CANCELLED: { ar: "ملغى", en: "Cancelled", tone: "danger" },
  NO_SHOW: { ar: "لم يحضر", en: "No-show", tone: "danger" },
};

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const CANCELLABLE_STATUSES = ["PENDING_PAYMENT", "PAID", "CONFIRMED"];

interface PageProps {
  params: Promise<{ id: string }>;
}

/**
 * Appointment detail page — /app/appointments/[id]
 *
 * Shows full details of a single appointment:
 *   - Date, time, status
 *   - Attorney info (name, rating, link to profile)
 *   - Matter type, description, urgency, budget
 *   - Payment status + Payment ref
 *   - Attorney notes (if completed)
 *   - Cancel button (if cancellable)
 *   - Message attorney button
 *
 * Security: isClient || isAssignedLawyer || isAdmin — else notFound().
 */
export default async function AppointmentDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: {
      lawyer: {
        include: {
          user: { select: { name: true } },
        },
      },
      payment: { select: { status: true, amount: true, paymentRef: true } },
      analysis: { select: { id: true, documentTitle: true } },
    },
  });

  if (!appointment) notFound();

  // IDOR protection
  const isClient = appointment.clientUserId === session.id;
  const isAssignedLawyer = session.lawyerId && appointment.lawyerProfileId === session.lawyerId;
  const isAdmin = session.role === "ADMIN";
  if (!isClient && !isAssignedLawyer && !isAdmin) notFound();

  // Resolve the conversation for this appointment (if any) — Conversation
  // has lawyerId + matterId but NOT appointmentId, so we match by the
  // appointment's lawyer + client.
  let conversation: { id: string } | null = null;
  try {
    conversation = await prisma.conversation.findFirst({
      where: {
        clientUserId: appointment.clientUserId,
        lawyerId: appointment.lawyerProfileId,
      },
      select: { id: true },
      orderBy: { lastMessageAt: "desc" },
    });
  } catch {
    // no conversation
  }

  const status = statusLabels[appointment.status] ?? { ar: appointment.status, en: appointment.status, tone: "neutral" as const };
  const canCancel = CANCELLABLE_STATUSES.includes(appointment.status);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-3xl">
        <Link href="/appointments" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <BackIcon className="h-4 w-4" />
          {t("العودة للمواعيد", "Back to Appointments")}
        </Link>

        {/* Hero */}
        <Card className="mb-4">
          <CardBody>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
              {appointment.urgency === "high" && (
                <Badge tone="danger" icon={<AlertCircle className="h-3 w-3" />}>
                  {t("عاجل", "Urgent")}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
                <Calendar className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-ink-900">
                  {formatDate(appointment.startAt)}
                </h1>
                <p className="text-sm text-ink-500">
                  {appointment.startAt.toLocaleTimeString(isAr ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })} — {appointment.endAt.toLocaleTimeString(isAr ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Two-column: details + attorney */}
        <div className="grid gap-4 md:grid-cols-3">
          {/* Appointment details */}
          <Card className="md:col-span-2">
            <CardHeader title={t("تفاصيل الموعد", "Appointment Details")} icon={<Clock className="h-4 w-4" />} />
            <CardBody className="space-y-3">
              {appointment.matterType && (
                <DetailRow label={t("نوع القضية", "Matter type")} value={appointment.matterType} />
              )}
              {appointment.city && (
                <DetailRow label={t("المدينة", "City")} value={appointment.city} icon={<MapPin className="h-3 w-3" />} />
              )}
              {appointment.urgency && (
                <DetailRow label={t("الأولوية", "Urgency")} value={appointment.urgency} />
              )}
              {appointment.budget != null && (
                <DetailRow label={t("الميزانية", "Budget")} value={`${appointment.budget} ${t("درهم", "AED")}`} />
              )}
              {appointment.description && (
                <div>
                  <span className="text-xs font-medium text-ink-500">{t("الوصف", "Description")}</span>
                  <p className="mt-1 text-sm text-ink-700">{appointment.description}</p>
                </div>
              )}
              {appointment.attorneyNotes && appointment.status === "COMPLETED" && (
                <Alert variant="info" title={t("ملاحظات المحامي", "Attorney notes")}>
                  {appointment.attorneyNotes}
                </Alert>
              )}
            </CardBody>
          </Card>

          {/* Attorney + payment sidebar */}
          <div className="space-y-4">
            {appointment.lawyer && (
              <Card>
                <CardHeader title={t("المحامي", "Attorney")} icon={<Gavel className="h-4 w-4" />} />
                <CardBody>
                  <Link
                    href={`/lawyers/${appointment.lawyer.id}`}
                    className="font-semibold text-ink-900 hover:text-brand-700"
                  >
                    {appointment.lawyer.user.name}
                  </Link>
                  <p className="mt-1 text-xs text-ink-500">
                    ⭐ {appointment.lawyer.rating.toFixed(1)} · {appointment.lawyer.cities.join("، ")}
                  </p>
                  {conversation && (
                    <Link href={`/app/messages/${conversation.id}`} className="mt-2 inline-block">
                      <Button size="sm" variant="outline" icon={<MessageSquare className="h-3 w-3" />}>
                        {t("راسل المحامي", "Message attorney")}
                      </Button>
                    </Link>
                  )}
                </CardBody>
              </Card>
            )}

            {/* Payment */}
            {appointment.payment && (
              <Card>
                <CardHeader title={t("الدفع", "Payment")} icon={<CreditCard className="h-4 w-4" />} />
                <CardBody className="space-y-2">
                  <DetailRow
                    label={t("الحالة", "Status")}
                    value={
                      <Badge tone={appointment.payment.status === "PAID" ? "success" : appointment.payment.status === "REFUNDED" ? "neutral" : "warning"}>
                        {appointment.payment.status}
                      </Badge>
                    }
                  />
                  <DetailRow
                    label={t("المبلغ", "Amount")}
                    value={`${(appointment.payment.amount / 100).toFixed(0)} ${t("درهم", "AED")}`}
                  />
                  {appointment.payment.paymentRef && (
                    <DetailRow
                      label="Payment"
                      value={<code className="text-xs" dir="ltr">{appointment.payment.paymentRef}</code>}
                    />
                  )}
                </CardBody>
              </Card>
            )}

            {/* Linked analysis */}
            {appointment.analysis && (
              <Card>
                <CardHeader title={t("التحليل المرتبط", "Linked Analysis")} icon={<FileText className="h-4 w-4" />} />
                <CardBody>
                  <Link
                    href={`/analyses/${appointment.analysis.id}`}
                    className="text-sm font-semibold text-brand-700 hover:underline"
                  >
                    {appointment.analysis.documentTitle?.slice(0, 40) ?? t("تحليل قانوني", "Legal analysis")}
                  </Link>
                </CardBody>
              </Card>
            )}

            {/* Cancel button */}
            {canCancel && isClient && (
              <Card className="border-rose-200">
                <CardBody>
                  <form action={`/api/appointments/${appointment.id}`} method="PATCH">
                    <Button variant="destructive" className="w-full" icon={<XCircle className="h-4 w-4" />}>
                      {t("إلغاء الموعد", "Cancel appointment")}
                    </Button>
                  </form>
                  {appointment.payment?.status === "PAID" && (
                    <p className="mt-2 text-center text-xs text-ink-500">
                      {t("سيتم استرداد المبلغ المدفوع.", "Payment will be refunded.")}
                    </p>
                  )}
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1 text-xs font-medium text-ink-500">
        {icon}
        {label}
      </span>
      <span className="text-sm font-semibold text-ink-900">{value}</span>
    </div>
  );
}
