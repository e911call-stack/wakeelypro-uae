"use client";

import {useEffect, useState} from "react";
import {useParams, useRouter} from "next/navigation";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Badge} from "@/components/ui/badge";
import {Alert} from "@/components/ui/alert";
import {useLocale} from "@/lib/locale-provider";
import {useSession} from "@/lib/session-provider";
import {formatAedFromFils} from "@/lib/money";
import {Scale, CheckCircle2, Clock, AlertCircle, ArrowLeft, Copy, ClipboardCheck} from "lucide-react";
import type {ConsultationStatus} from "@/lib/types";

interface ConsultationData {
  id: string;
  analysisId: string;
  status: ConsultationStatus;
  question?: string;
  attorneyNotes?: string;
  roundNumber: number;
  payment: { status: string; paymentRef: string; amount: number; provider?: string | null; checkoutUrl?: string | null } | null;
  amount: number;
  bankIban?: string | null;
  merchantName?: string;
}

const STATUS_BADGE: Record<ConsultationStatus, { label: string; tone: "info" | "warning" | "success" | "neutral" }> = {
  REQUESTED: { label: "consultationPending", tone: "warning" },
  PAID: { label: "consultationPaid", tone: "info" },
  ASSIGNED: { label: "consultationAssigned", tone: "info" },
  COMPLETED: { label: "consultationCompleted", tone: "success" },
};

export default function ConsultationPage() {
  const params = useParams();
  const router = useRouter();
  const { t, locale } = useLocale();
  const { } = useSession(); // session context unused here (public page shell)
  const [data, setData] = useState<ConsultationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const consultationId = params.id as string;

  useEffect(() => {
    if (!consultationId) return;
    fetch(`/api/consultations/${consultationId}`)
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [consultationId]);

  const copyRef = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (loading) {
    return (
      <div className="container-page py-16 text-center">
        <p className="text-ink-500">{t.common.loading}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container-page py-16 text-center">
        <Alert variant="danger">
          <AlertCircle className="h-4 w-4" />
          {locale === "ar" ? "لم يتم العثور على طلب المراجعة" : "Consultation not found"}
        </Alert>
        <Button className="mt-4" onClick={() => router.push("/dashboard")}>
          {locale === "ar" ? "العودة للوحة التحكم" : "Back to dashboard"}
        </Button>
      </div>
    );
  }

  const badge = STATUS_BADGE[data.status];

  return (
    <div className="container-page max-w-2xl py-12">
      <button
        type="button"
        onClick={() => router.back()}
        className="mb-6 flex items-center gap-2 text-sm text-ink-600 hover:text-ink-900"
      >
        <ArrowLeft className="h-4 w-4" />
        {t.common.back}
      </button>

      <div className="mb-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <Scale className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">
          {locale === "ar" ? `طلب مراجعة محامٍ #${data.roundNumber}` : `Attorney Review Request #${data.roundNumber}`}
        </h1>
        <div className="mt-2">
          <Badge tone={badge.tone} icon={data.status === "COMPLETED" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}>
            {(t as unknown as Record<string, Record<string, string>>).common?.[badge.label] ?? badge.label}
          </Badge>
        </div>
      </div>

      {/* Payment instructions (gateway checkout or manual transfer) — shown while payment is pending */}
      {data.status === "REQUESTED" && data.payment && (
        <Card className="mb-6 ring-2 ring-brand-200">
          <CardHeader title={t.common.paymentInstructions} icon={<ClipboardCheck className="h-5 w-5" />} />
          <CardBody>
            <Alert variant="info" className="mb-4">
              <div className="text-sm">
                {data.payment.checkoutUrl
                  ? (locale === "ar"
                    ? "ادفع عبر بوابة الدفع الآمنة أدناه بالدرهم الإماراتي. سيُؤكَّد طلبك تلقائياً عند اكتمال الدفع."
                    : "Pay securely via the payment gateway below in AED. Your request is confirmed automatically once payment completes.")
                  : (locale === "ar"
                    ? "حوّل المبلغ إلى الحساب البنكي الإماراتي أدناه مستخدماً رقم المرجع. سيُؤكَّد الدفع بعد التحقق (عادة خلال 24 ساعة)."
                    : "Transfer the amount to the UAE bank account below using the reference number. Payment is confirmed after verification (usually within 24 hours).")}
              </div>
            </Alert>
            {data.payment.checkoutUrl && (
              <a
                href={data.payment.checkoutUrl}
                className="mb-4 inline-flex w-full items-center justify-center rounded-xl bg-brand-600 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-brand-700"
              >
                {locale === "ar"
                  ? `ادفع ${formatAedFromFils(data.payment.amount, { locale })} درهم الآن`
                  : `Pay ${formatAedFromFils(data.payment.amount, { locale })} AED now`}
              </a>
            )}
            <div className="space-y-3 rounded-xl bg-ink-50 p-5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-ink-600">{t.common.paymentMerchant}</span>
                <span className="font-semibold text-ink-900">{data.merchantName ?? "WakeelyPro"}</span>
              </div>
              {!data.payment.checkoutUrl && data.bankIban && (
                <div className="flex items-center justify-between">
                  <span className="text-ink-600">{locale === "ar" ? "حساب بنكي إماراتي (IBAN)" : "UAE bank account (IBAN)"}</span>
                  <span className="font-semibold text-ink-900" dir="ltr">{data.bankIban}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-ink-600">{t.common.paymentReference}</span>
                <div className="flex items-center gap-2">
                  <code className="rounded bg-white px-2 py-1 font-mono text-sm font-bold text-brand-700">
                    {data.payment.paymentRef}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyRef(data.payment!.paymentRef)}
                    className="rounded-lg p-1.5 text-ink-400 hover:bg-white hover:text-ink-900"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-ink-200 pt-3">
                <span className="text-ink-600">{t.common.paymentAmount}</span>
                <span className="text-lg font-bold text-ink-900">{formatAedFromFils(data.payment.amount, { locale })} AED</span>
              </div>
            </div>
            {copied && (
              <p className="mt-2 text-xs text-emerald-600">
                {locale === "ar" ? "تم النسخ!" : "Copied!"}
              </p>
            )}
            <p className="mt-3 text-xs text-ink-500">{t.common.paymentNote}</p>
          </CardBody>
        </Card>
      )}

      {/* User's question */}
      {data.question && (
        <Card className="mb-6">
          <CardHeader title={t.common.consultationQuestion} />
          <CardBody>
            <p className="text-sm text-ink-700">{data.question}</p>
          </CardBody>
        </Card>
      )}

      {/* Attorney's notes - shown when completed */}
      {data.attorneyNotes && (
        <Card className="mb-6 ring-2 ring-emerald-200">
          <CardHeader
            title={t.common.attorneyNotes}
            icon={<CheckCircle2 className="h-5 w-5 text-emerald-600" />}
          />
          <CardBody>
            <div className="prose prose-sm max-w-none text-ink-700">
              <div className="whitespace-pre-wrap rounded-xl bg-emerald-50 p-5 text-sm leading-7">
                {data.attorneyNotes}
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="mt-8 text-center">
        <Button onClick={() => router.push(`/analyses/${data.analysisId}`)}>
          {locale === "ar" ? "العودة للتحليل" : "Back to analysis"}
        </Button>
      </div>
    </div>
  );
}
