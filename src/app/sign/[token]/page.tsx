import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getByToken, markViewed } from "@/lib/legal-agreements/service";
import { DISPATCH_STATUS_LABELS } from "@/lib/legal-agreements/status";
import { formatDubaiAr } from "@/lib/legal-agreements/dates";
import { ContractDocument } from "@/components/legal-agreements/contract-document";
import { SigningFlow } from "@/components/sign/signing-flow";
import { prisma } from "@/lib/db";
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck, XCircle } from "lucide-react";
import type { AgreementFieldValues, AgreementSection } from "@/lib/legal-agreements/types";

/**
 * Public signing page — reached ONLY via the single-signer emailed link.
 * The token grants view/sign rights for this one signer and nothing else:
 * invalid tokens 404 with no data, the page is noindex/no-store, and
 * signing additionally requires email-OTP proof (see /api/esign/*).
 * Template production/editing does NOT exist here — Super Admin only.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "توقيع اتفاقية — WakeelyPro",
  robots: { index: false, follow: false },
};

async function clientIp(): Promise<string | null> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return h.get("x-real-ip");
}

export default async function SignPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const found = await getByToken(token);
  if (!found) notFound();

  const { signer, dispatch } = found;
  const h = await headers();
  await markViewed(signer.id, {
    ip: await clientIp(),
    userAgent: h.get("user-agent"),
  }).catch(() => undefined);

  // Re-read after view-marking so statuses shown are current.
  const fresh = await getByToken(token);
  const signerNow = fresh?.signer ?? signer;
  const dispatchNow = fresh?.dispatch ?? dispatch;

  const fields = dispatchNow.fields as unknown as AgreementFieldValues;
  const body = dispatchNow.body as unknown as AgreementSection[];
  const allSigners = await prisma.legalAgreementSigner.findMany({
    where: { dispatchId: dispatchNow.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, labelAr: true, signerName: true, signerEmail: true, status: true, signedAt: true },
  });
  const statusLabel = DISPATCH_STATUS_LABELS[dispatchNow.status];

  const tokenExpired =
    (signerNow.tokenExpiresAt && signerNow.tokenExpiresAt.getTime() < Date.now()) ||
    (dispatchNow.expiresAt && dispatchNow.expiresAt.getTime() < Date.now());

  const card = (
    icon: React.ReactNode,
    title: string,
    bodyText: string,
    tone: string,
  ) => (
    <div className={`rounded-2xl border p-6 text-center ${tone}`}>
      {icon}
      <p className="mt-3 font-bold">{title}</p>
      <p className="mt-1 text-sm leading-7">{bodyText}</p>
    </div>
  );

  return (
    <main dir="rtl" lang="ar" className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
      <header className="mb-6 text-center">
        <p className="text-lg font-extrabold text-ink-900">
          WakeelyPro <span className="font-medium text-ink-400">•</span>{" "}
          <span className="text-base font-bold text-brand-700">توقيع إلكتروني آمن</span>
        </p>
        <p className="mt-1 text-sm text-ink-500">
          رقم المرجع: <span dir="ltr" className="font-semibold text-brand-700">{dispatchNow.refNo}</span>
          {statusLabel && <> • {statusLabel.ar}</>}
        </p>
        <p className="mt-1 flex items-center justify-center gap-1 text-xs text-ink-400">
          <ShieldCheck className="h-4 w-4" />
          هذا الرابط خاص بك بصفتك {signerNow.labelAr} ({signerNow.signerName}) — لا تشاركه مع أحد
        </p>
      </header>

      <div className="space-y-6">
        <ContractDocument
          titleAr={dispatchNow.titleAr}
          refNo={dispatchNow.refNo}
          fields={fields}
          sections={body}
          signers={allSigners.map((s) => ({
            partyLabelAr: s.labelAr,
            signerName: s.signerName,
            signerEmail: s.signerEmail,
            status: s.status,
            signedAt: s.signedAt,
          }))}
        />

        {signerNow.status === "SIGNED" ? (
          card(
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />,
            "تم تسجيل توقيعك بنجاح",
            dispatchNow.status === "SIGNED"
              ? `اكتمل توقيع الطرفين على هذه الاتفاقية في ${dispatchNow.completedAt ? formatDubaiAr(dispatchNow.completedAt) : ""} (بتوقيت دبي)، وأُرسلت النسخة الموقّعة والمختومة إلى بريديك الطرفين.`
              : "بانتظار توقيع الطرف الآخر لاكتمال الاتفاقية. ستصلك النسخة النهائية المختومة على بريدك عند اكتمال التوقيعين.",
            "border-emerald-200 bg-emerald-50 text-emerald-900",
          )
        ) : signerNow.status === "DECLINED" || dispatchNow.status === "DECLINED" ? (
          card(
            <XCircle className="mx-auto h-10 w-10 text-red-500" />,
            "تم رفض التوقيع على هذه الاتفاقية",
            "لن يتم إتمام هذه الاتفاقية. إذا كان هذا خطأ، تواصل مع إدارة المنصة لطلب رابط جديد.",
            "border-red-200 bg-red-50 text-red-800",
          )
        ) : dispatchNow.status === "REVOKED" ? (
          card(
            <XCircle className="mx-auto h-10 w-10 text-red-500" />,
            "أُلغيت هذه الاتفاقية من إدارة المنصة",
            "لم يعد هذا الرابط صالحاً للتوقيع. تواصل مع إدارة المنصة إن كان لديك استفسار.",
            "border-red-200 bg-red-50 text-red-800",
          )
        ) : dispatchNow.status === "EXPIRED" || tokenExpired ? (
          card(
            <Clock className="mx-auto h-10 w-10 text-amber-600" />,
            "انتهت صلاحية رابط التوقيع",
            "لقد انتهت مهلة التوقيع المحددة لهذه الاتفاقية. تواصل مع إدارة المنصة لطلب إعادة إرسال رابط جديد.",
            "border-amber-200 bg-amber-50 text-amber-900",
          )
        ) : dispatchNow.status === "SIGNED" ? (
          card(
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />,
            "اكتمل توقيع الطرفين",
            "هذه الاتفاقية موقّعة ومختومة إلكترونياً. أُرسلت نسختها المعتمدة إلى بريديك الطرفين.",
            "border-emerald-200 bg-emerald-50 text-emerald-900",
          )
        ) : (
          <SigningFlow token={token} signerEmail={signerNow.signerEmail} />
        )}

        {tokenExpired && dispatchNow.status !== "EXPIRED" && (
          <p className="flex items-center justify-center gap-1 text-center text-xs text-ink-400">
            <AlertTriangle className="h-4 w-4" /> انتهت صلاحية هذا الرابط
          </p>
        )}
      </div>
    </main>
  );
}
