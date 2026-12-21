import {cookies} from "next/headers";
import {requireSession} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {formatDate} from "@/lib/utils";
import {formatAed} from "@/lib/admin/metrics";
import Link from "next/link";
import {CreditCard, Stethoscope, Calendar, CheckCircle2, Clock, XCircle, Receipt} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  PAID: { ar: "مدفوع", en: "Paid", tone: "success" },
  PENDING: { ar: "قيد المعالجة", en: "Pending", tone: "warning" },
  REFUND_PENDING: { ar: "الاسترداد قيد المعالجة", en: "Refund pending", tone: "warning" },
  REFUNDED: { ar: "مسترد", en: "Refunded", tone: "neutral" },
  FAILED: { ar: "فشل", en: "Failed", tone: "danger" },
};

const kindLabels: Record<string, { ar: string; en: string }> = {
  consultation: { ar: "استشارة", en: "Consultation" },
  appointment_booking: { ar: "موعد", en: "Appointment" },
  single_report: { ar: "تقرير واحد", en: "Single report" },
  monthly_sub: { ar: "اشتراك شهري", en: "Monthly subscription" },
  lawyer_sub: { ar: "اشتراك محامٍ", en: "Lawyer subscription" },
};

/**
 * Payment History — /app/payments
 *
 * Shows the user's real payment history. Per spec §40-43:
 *   - Show date, service, attorney (where relevant), amount, status
 *   - Use actual PaymentStatus: PENDING / PAID / FAILED / REFUNDED
 *   - No fake financial data
 *
 * Security: all queries scoped by session.id.
 */
export default async function UserPaymentsPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  let payments: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    kind: string;
    paymentRef: string | null;
    createdAt: Date;
    consultation: { id: string; lawyerId: string | null; analysis: { documentTitle: string | null } | null } | null;
    appointment: { id: string; startAt: Date; lawyerProfileId: string } | null;
  }> = [];
  let lawyerMap = new Map<string, string>();
  try {
    payments = await prisma.payment.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        consultation: {
          select: {
            id: true,
            lawyerId: true,
            analysis: { select: { documentTitle: true } },
          },
        },
        appointment: {
          select: {
            id: true,
            startAt: true,
            lawyerProfileId: true,
          },
        },
      },
    });

    // Resolve lawyer names manually (lawyerId/lawyerProfileId are plain strings).
    const lawyerIds = new Set<string>();
    for (const p of payments) {
      if (p.consultation?.lawyerId) lawyerIds.add(p.consultation.lawyerId);
      if (p.appointment?.lawyerProfileId) lawyerIds.add(p.appointment.lawyerProfileId);
    }
    if (lawyerIds.size > 0) {
      const lawyers = await prisma.lawyerProfile.findMany({
        where: { id: { in: Array.from(lawyerIds) } },
        include: { user: { select: { name: true } } },
      });
      lawyerMap = new Map(lawyers.map((l) => [l.id, l.user.name]));
    }
  } catch {
    // empty list
  }

  const totalPaid = payments.filter((p) => p.status === "PAID").reduce((sum, p) => sum + p.amount, 0);
  const totalPending = payments.filter((p) => p.status === "PENDING").reduce((sum, p) => sum + p.amount, 0);
  const totalRefunded = payments.filter((p) => p.status === "REFUNDED").reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
            {t("مدفوعاتي", "My Payments")}
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            {t("سجل مدفوعاتك على منصة ويكيلي برو.", "Your payment history on WakeelyPro.")}
          </p>
        </div>

        {/* Stats */}
        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">
                  {formatAed(totalPaid)} <span className="text-xs font-medium text-ink-500">AED</span>
                </div>
                <div className="text-xs text-ink-500">{t("مدفوع", "Paid")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-amber-100 text-amber-600">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">
                  {formatAed(totalPending)} <span className="text-xs font-medium text-ink-500">AED</span>
                </div>
                <div className="text-xs text-ink-500">{t("قيد المعالجة", "Pending")}</div>
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="flex items-center gap-3 py-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-ink-100 text-ink-600">
                <XCircle className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xl font-extrabold text-ink-900">
                  {formatAed(totalRefunded)} <span className="text-xs font-medium text-ink-500">AED</span>
                </div>
                <div className="text-xs text-ink-500">{t("مسترد", "Refunded")}</div>
              </div>
            </CardBody>
          </Card>
        </div>

        {/* Payment list */}
        {payments.length === 0 ? (
          <Card>
            <CardBody className="py-12 text-center">
              <Receipt className="mx-auto h-12 w-12 text-ink-300" />
              <h2 className="mt-4 text-lg font-semibold text-ink-900">
                {t("لا توجد مدفوعات بعد", "No payments yet")}
              </h2>
              <p className="mt-1 text-sm text-ink-500">
                {t(
                  "ستظهر هنا مدفوعاتك عند طلب استشارة أو اشتراك.",
                  "Your payments will appear here when you request a consultation or subscription.",
                )}
              </p>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader
              title={t("سجل المدفوعات", "Payment History")}
              description={t(`${payments.length} عملية`, `${payments.length} transactions`)}
              icon={<CreditCard className="h-5 w-5" />}
            />
            <CardBody className="p-0">
              <ul className="divide-y divide-ink-100">
                {payments.map((p) => {
                  const status = statusLabels[p.status] ?? { ar: p.status, en: p.status, tone: "neutral" as const };
                  const kind = kindLabels[p.kind] ?? { ar: p.kind, en: p.kind };
                  const linkedConsultation = p.consultation;
                  const linkedAppointment = p.appointment;
                  const consultationLawyerName = linkedConsultation?.lawyerId ? lawyerMap.get(linkedConsultation.lawyerId) ?? null : null;
                  const appointmentLawyerName = linkedAppointment ? lawyerMap.get(linkedAppointment.lawyerProfileId) ?? null : null;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-ink-50/50">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-ink-100 text-ink-600">
                          {p.kind === "consultation" ? <Stethoscope className="h-5 w-5" /> : p.kind === "appointment_booking" ? <Calendar className="h-5 w-5" /> : <CreditCard className="h-5 w-5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-ink-900">
                              {formatAed(p.amount)} <span className="text-xs font-medium text-ink-500">{p.currency}</span>
                            </span>
                            <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
                            <Badge tone="neutral">{isAr ? kind.ar : kind.en}</Badge>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                            <span>{formatDate(p.createdAt)}</span>
                            {p.paymentRef && <span>·</span>}
                            {p.paymentRef && <span dir="ltr">{p.paymentRef}</span>}
                            {consultationLawyerName && (
                              <>
                                <span>·</span>
                                <span>{consultationLawyerName}</span>
                              </>
                            )}
                            {appointmentLawyerName && (
                              <>
                                <span>·</span>
                                <span>{appointmentLawyerName}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      {/* Link to consultation/appointment if exists */}
                      {linkedConsultation && (
                        <Link href={`/consultations/${linkedConsultation.id}`}>
                          <Button size="sm" variant="outline">
                            {t("عرض", "View")}
                          </Button>
                        </Link>
                      )}
                      {linkedAppointment && !linkedConsultation && (
                        <Link href={`/app/appointments/${linkedAppointment.id}`}>
                          <Button size="sm" variant="outline">
                            {t("عرض", "View")}
                          </Button>
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardBody>
          </Card>
        )}

        <div className="mt-6 flex items-center justify-between">
          <Link href="/app/subscription">
            <Button variant="outline" size="sm">
              {t("عرض الاشتراك", "View subscription")}
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
