import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requirePermission} from "@/lib/session-server";
import {getAdminPaymentById} from "@/lib/admin/payments";
import {AdminActionButton} from "@/components/admin/action-button";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {ArrowRight, ArrowLeft, CreditCard, User as UserIcon, Mail, Phone, Calendar, FileText, Clock, Stethoscope, AlertTriangle, History, ExternalLink} from "lucide-react";
import {formatAed} from "@/lib/admin/metrics";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = {
  PAID: "success",
  PENDING: "warning",
  REFUND_PENDING: "warning",
  REFUNDED: "neutral",
  FAILED: "danger",
};

export default async function AdminPaymentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("payments:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const payment = await getAdminPaymentById(id);
  if (!payment) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  // REFUND_PENDING is set by the cancel flows; the ops team closes it here
  // once the money has really been returned via the Payment dashboard.
  const _canRefund = payment.status === "PAID" || payment.status === "REFUND_PENDING";

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link
        href="/admin/payments"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
      >
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للمدفوعات", "Back to Payments")}
      </Link>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
            <CreditCard className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">
              {formatAed(payment.amount)} <span className="text-base font-semibold text-ink-500">{payment.currency}</span>
            </h1>
            <p className="text-sm text-ink-500">
              {t("معرّف الدفعة", "Payment ID")}: <code className="text-xs">{payment.id}</code>
            </p>
          </div>
        </div>
        <Badge tone={STATUS_TONE[payment.status] ?? "neutral"} className="text-sm">
          {payment.status}
        </Badge>
      </div>

      {/* Refund action card — only shown if the user can refund AND the payment is refundable */}
      {payment.status === "PAID" && (
        <Card className="mb-6 border-rose-200 bg-rose-50/40">
          <CardHeader
            title={t("استرداد الدفعة", "Refund this payment")}
            description={t(
              "الاسترداد نهائي ولا يمكن التراجع عنه. سيُسجّل في سجل التدقيق مع السبب.",
              "Refunds are final and cannot be undone. The reason will be recorded in the audit log.",
            )}
            icon={<AlertTriangle className="h-5 w-5 text-rose-600" />}
          />
          <CardBody className="space-y-3">
            <div className="rounded-lg border border-rose-200 bg-white p-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink-600">{t("المبلغ المسترد", "Refund amount")}</span>
                <span className="font-bold text-rose-700">
                  {formatAed(payment.amount)} {payment.currency}
                </span>
              </div>
            </div>
            <AdminActionButton
              href={`/api/admin/payments/${payment.id}/refund`}
              method="POST"
              label={t("استرداد المبلغ كاملاً", "Refund full amount")}
              variant="destructive"
              icon={<AlertTriangle className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب الاسترداد (إلزامي):", "Reason for refund (required):")}
              requireTypedConfirm
              confirmText={t("REFUND", "REFUND")}
              refreshAfter
            />
            <p className="text-xs text-ink-500">
              {t(
                "يستخدم هذا الإجراء قفل صفّ على قاعدة البيانات لمنع الاسترداد المزدوج. حتى لو نقر مديران \"استرداد\" في نفس اللحظة، واحد فقط سينجح.",
                "Uses a database row lock to prevent double-refunds. Even if two admins click \"Refund\" at the same instant, only one will succeed.",
              )}
            </p>
          </CardBody>
        </Card>
      )}

      {/* Already refunded notice */}
      {payment.status === "REFUNDED" && (
        <Card className="mb-6 border-ink-200 bg-ink-50/40">
          <CardBody className="flex items-center gap-3 py-4">
            <History className="h-5 w-5 text-ink-500" />
            <div>
              <p className="text-sm font-semibold text-ink-700">
                {t("تم استرداد هذه الدفعة", "This payment has been refunded")}
              </p>
              <p className="text-xs text-ink-500">
                {t("راجع سجل التدقيق أدناه لمعرفة من قام بالاسترداد ومتى ولماذا.", "See the audit log below for who refunded it, when, and why.")}
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Not refundable notice */}
      {(payment.status === "PENDING" || payment.status === "FAILED") && (
        <Card className="mb-6 border-amber-200 bg-amber-50/40">
          <CardBody className="flex items-center gap-3 py-4">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-800">
                {t(
                  `لا يمكن استرداد دفعة بحالة ${payment.status}`,
                  `Cannot refund a payment with status ${payment.status}`,
                )}
              </p>
              <p className="text-xs text-amber-700">
                {payment.status === "PENDING"
                  ? t("الدفعة قيد المعالجة. انتظر تأكيد البوابة.", "Payment is pending gateway confirmation.")
                  : t("الدفعة فشلت بالفعل — لا يوجد مبلغ لاسترداده.", "Payment already failed — no amount to refund.")}
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Two-column layout: details + linked entities */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Payment details */}
        <Card>
          <CardHeader title={t("تفاصيل الدفعة", "Payment details")} icon={<CreditCard className="h-5 w-5" />} />
          <CardBody className="space-y-3">
            <DetailRow label={t("المبلغ", "Amount")} value={`${formatAed(payment.amount)} ${payment.currency}`} bold />
            <DetailRow label={t("العملة", "Currency")} value={payment.currency} />
            <DetailRow label={t("الحالة", "Status")} value={<Badge tone={STATUS_TONE[payment.status] ?? "neutral"}>{payment.status}</Badge>} />
            <DetailRow label={t("النوع", "Kind")} value={
              <span className="rounded bg-ink-100 px-1.5 py-0.5 text-xs font-medium uppercase tracking-wide text-ink-700">
                {payment.kind}
              </span>
            } />
            <DetailRow label={t("مرجع Payment", "Payment ref")} value={payment.paymentRef ?? "—"} dir="ltr" />
            <DetailRow label={t("معرّف البوابة", "External ID")} value={payment.externalId ?? "—"} dir="ltr" />
            <DetailRow label={t("رابط الفاتورة", "Invoice URL")} value={
              payment.invoiceUrl
                ? <a href={payment.invoiceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
                    {t("عرض", "View")} <ExternalLink className="h-3 w-3" />
                  </a>
                : "—"
            } />
            <DetailRow label={t("تاريخ الإنشاء", "Created")} value={payment.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")} />
            <DetailRow label={t("آخر تحديث", "Updated")} value={payment.updatedAt.toLocaleString(isAr ? "ar-AE" : "en-US")} />
          </CardBody>
        </Card>

        {/* User + linked entities */}
        <Card>
          <CardHeader title={t("المستخدم والروابط", "User & links")} icon={<UserIcon className="h-5 w-5" />} />
          <CardBody className="space-y-4">
            {/* User */}
            <div>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{t("المستخدم", "User")}</h4>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm">
                  <UserIcon className="h-3.5 w-3.5 text-ink-400" />
                  <span className="font-semibold text-ink-900">{payment.userName ?? "—"}</span>
                </div>
                {payment.userEmail && (
                  <div className="flex items-center gap-2 text-xs text-ink-600">
                    <Mail className="h-3.5 w-3.5 text-ink-400" />
                    <span dir="ltr">{payment.userEmail}</span>
                  </div>
                )}
                {payment.userPhone && (
                  <div className="flex items-center gap-2 text-xs text-ink-600">
                    <Phone className="h-3.5 w-3.5 text-ink-400" />
                    <span dir="ltr">{payment.userPhone}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Linked consultation */}
            {payment.consultationId && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{t("استشارة مرتبطة", "Linked consultation")}</h4>
                <Link href={`/admin/consultations/${payment.consultationId}`} className="block rounded-lg border border-ink-200 p-3 hover:bg-ink-50">
                  <div className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                    <Stethoscope className="h-4 w-4" />
                    {t("استشارة", "Consultation")} #{payment.consultationId.slice(-8)}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-ink-500">
                    <Badge tone="neutral">{payment.consultationStatus}</Badge>
                  </div>
                  {payment.consultationQuestion && (
                    <p className="mt-1 line-clamp-2 text-xs text-ink-600">"{payment.consultationQuestion}"</p>
                  )}
                  {payment.analysisDocumentTitle && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-ink-500">
                      <FileText className="h-3 w-3" />
                      {payment.analysisDocumentTitle}
                    </p>
                  )}
                </Link>
              </div>
            )}

            {/* Linked appointment */}
            {payment.appointmentId && (
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">{t("موعد مرتبط", "Linked appointment")}</h4>
                <Link href={`/admin/appointments/${payment.appointmentId}`} className="block rounded-lg border border-ink-200 p-3 hover:bg-ink-50">
                  <div className="flex items-center gap-2 text-sm font-semibold text-brand-700">
                    <Calendar className="h-4 w-4" />
                    {t("موعد", "Appointment")} #{payment.appointmentId.slice(-8)}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-ink-500">
                    <Clock className="h-3 w-3" />
                    {payment.appointmentStartAt && new Date(payment.appointmentStartAt).toLocaleString(isAr ? "ar-AE" : "en-US")}
                  </div>
                  <div className="mt-1">
                    <Badge tone="neutral">{payment.appointmentStatus}</Badge>
                  </div>
                </Link>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Audit log */}
      <Card className="mt-4">
        <CardHeader
          title={t("سجل التدقيق", "Audit log")}
          description={t("آخر 20 حدث على هذه الدفعة", "Last 20 events on this payment")}
          icon={<History className="h-5 w-5" />}
        />
        <CardBody className="p-0">
          {payment.auditLogs.length === 0 ? (
            <div className="py-12 text-center text-ink-500">
              {t("لا أحداث في السجل بعد.", "No audit events yet.")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
                    <th className="px-4 py-3 text-start">{t("التاريخ", "Date")}</th>
                    <th className="px-4 py-3 text-start">{t("الإجراء", "Action")}</th>
                    <th className="px-4 py-3 text-start">{t("بواسطة", "By")}</th>
                    <th className="px-4 py-3 text-start">{t("السبب", "Reason code")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {payment.auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-ink-50/50">
                      <td className="px-4 py-3 text-xs text-ink-600">
                        {new Date(log.createdAt).toLocaleString(isAr ? "ar-AE" : "en-US")}
                      </td>
                      <td className="px-4 py-3">
                        <code className="text-xs font-semibold text-ink-900">{log.action}</code>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-600">
                        {log.actorName ?? (isAr ? "—" : "—")}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {log.reasonCode ? (
                          <Badge tone="neutral">{log.reasonCode}</Badge>
                        ) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function DetailRow({
  label,
  value,
  bold,
  dir,
}: {
  label: string;
  value: React.ReactNode;
  bold?: boolean;
  dir?: "ltr" | "rtl";
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-xs font-medium text-ink-500">{label}</span>
      <span
        className={`text-sm ${bold ? "font-bold text-ink-900" : "text-ink-700"}`}
        dir={dir}
      >
        {value}
      </span>
    </div>
  );
}
