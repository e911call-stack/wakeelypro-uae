"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SignaturePad } from "./signature-pad";
import { CheckCircle2, Loader2, MailCheck, PenLine, ShieldCheck, XCircle } from "lucide-react";

/**
 * Public signing flow (token-gated page):
 *  1) Email OTP — proves the signer controls the invited inbox.
 *  2) Typed name + drawn signature + explicit consent.
 *  3) Done (server sealed PDF when the second party signs).
 * Decline path included. All enforcement is server-side; this is UX only.
 */
export function SigningFlow({ token, signerEmail }: { token: string; signerEmail: string }) {
  const [step, setStep] = useState<"otp" | "sign" | "done" | "declined">("otp");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [typedName, setTypedName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [declineReason, setDeclineReason] = useState("");
  const [showDecline, setShowDecline] = useState(false);

  const post = async (path: string, body: unknown) => {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message ?? data.error ?? "حدث خطأ غير متوقع");
    return data as { message?: string; complete?: boolean };
  };

  const requestOtp = async () => {
    setBusy(true); setError(null);
    try {
      await post(`/api/esign/${token}/otp`, { action: "request" });
      setOtpSent(true);
      setNotice(`أُرسل رمز التحقق إلى بريدك ${signerEmail}. صالح لمدة 10 دقائق.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر إرسال الرمز");
    } finally { setBusy(false); }
  };

  const verifyOtp = async () => {
    setBusy(true); setError(null);
    try {
      await post(`/api/esign/${token}/otp`, { action: "verify", code: code.trim() });
      setStep("sign");
      setNotice("تم التحقق من بريدك الإلكتروني بنجاح. يمكنك الآن التوقيع.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "رمز التحقق غير صحيح");
    } finally { setBusy(false); }
  };

  const sign = async () => {
    setBusy(true); setError(null);
    try {
      const data = await post(`/api/esign/${token}/sign`, {
        typedName: typedName.trim(),
        signatureDataUrl: signature,
        consent,
      });
      setNotice(data.message ?? "تم التوقيع بنجاح");
      setStep("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر إتمام التوقيع");
    } finally { setBusy(false); }
  };

  const decline = async () => {
    if (!window.confirm("تأكيد رفض التوقيع على هذه الاتفاقية؟ سيتم إيقافها وإبلاغ الطرف الآخر.")) return;
    setBusy(true); setError(null);
    try {
      await post(`/api/esign/${token}/decline`, { reason: declineReason.trim() || undefined });
      setStep("declined");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر تسجيل الرفض");
    } finally { setBusy(false); }
  };

  if (step === "done") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <p className="mt-3 font-bold text-emerald-900">تم تسجيل توقيعك بنجاح</p>
        <p className="mt-1 text-sm leading-7 text-emerald-800">{notice}</p>
        <p className="mt-2 text-xs text-emerald-700">عند اكتمال توقيع الطرفين تصلك النسخة الموقّعة والمختومة على بريدك الإلكتروني.</p>
      </div>
    );
  }

  if (step === "declined") {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <XCircle className="mx-auto h-10 w-10 text-red-500" />
        <p className="mt-3 font-bold text-red-800">تم تسجيل رفضك للتوقيع</p>
        <p className="mt-1 text-sm text-red-700">لن يتم إتمام هذه الاتفاقية. شكراً لتوضيح موقفك.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-2xl border border-ink-200 bg-white p-6 shadow-sm">
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {step === "otp" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <MailCheck className="h-5 w-5 text-brand-600" />
            <h2 className="font-bold text-ink-900">الخطوة 1 من 2: التحقق من البريد الإلكتروني</h2>
          </div>
          <p className="text-sm leading-7 text-ink-600">
            قبل التوقيع نتحقق من أنك تملك البريد المدعو للتوقيع:{" "}
            <b dir="ltr">{signerEmail}</b>. سيصلك رمز من 6 أرقام صالح لمدة 10 دقائق.
          </p>
          {!otpSent ? (
            <Button onClick={requestOtp} disabled={busy} size="lg">
              {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <MailCheck className="me-2 h-4 w-4" />}
              إرسال رمز التحقق إلى بريدي
            </Button>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="otp">رمز التحقق (6 أرقام)</Label>
                <Input
                  id="otp"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="000000"
                  className="text-center text-xl tracking-[0.5em]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={verifyOtp} disabled={busy || code.length !== 6} size="lg">
                  {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <ShieldCheck className="me-2 h-4 w-4" />}
                  التحقق والمتابعة للتوقيع
                </Button>
                <Button variant="outline" onClick={requestOtp} disabled={busy}>
                  إعادة إرسال الرمز
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {step === "sign" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <PenLine className="h-5 w-5 text-brand-600" />
            <h2 className="font-bold text-ink-900">الخطوة 2 من 2: التوقيع الإلكتروني</h2>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="typedName">الاسم الكامل كما سيظهر في التوقيع</Label>
            <Input
              id="typedName"
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              placeholder="الاسم الرباعي / اسم المفوّض بالتوقيع"
            />
          </div>
          <div className="space-y-1.5">
            <Label>توقيعك المرسوم</Label>
            <SignaturePad onChange={setSignature} />
          </div>
          <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-brand-50 p-4 text-sm leading-7 text-brand-900">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            <span>
              أقرّ بأنني قرأت الاتفاقية كاملة وفهمت أحكامها، وأن توقيعي الإلكتروني أدناه
              صادر عني بإرادتي الحرة وله حجية التوقيع وفق قانون المعاملات الإلكترونية
              الإماراتي، وأن عمري/أهليتي تخوّلني التوقيع عن الطرف المذكور.
            </span>
          </label>
          <Button
            onClick={sign}
            disabled={busy || typedName.trim().length < 2 || !signature || !consent}
            size="lg"
            className="w-full sm:w-auto"
          >
            {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <PenLine className="me-2 h-4 w-4" />}
            اعتماد التوقيع وإرساله
          </Button>
          <p className="text-xs leading-6 text-ink-400">
            يُسجَّل توقيعك مع بصمة SHA-256 والوقت والتاريخ وعنوان IP ضمن محضر التوقيع
            المرفق بالنسخة المختومة. لا يمكن التراجع عن التوقيع بعد اعتماده — أي تعديل
            لاحق يتم عبر ملحق تعديلي موقّع من الطرفين.
          </p>
        </div>
      )}

      <div className="border-t border-ink-100 pt-4">
        {!showDecline ? (
          <button type="button" onClick={() => setShowDecline(true)} className="text-sm text-red-600 underline-offset-4 hover:underline">
            لا أرغب في التوقيع على هذه الاتفاقية
          </button>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="declineReason">سبب الرفض (اختياري)</Label>
              <Textarea
                id="declineReason"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                rows={3}
                placeholder="يمكنك توضيح سبب عدم الرغبة في التوقيع…"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="destructive" onClick={decline} disabled={busy}>
                {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : null}
                تأكيد الرفض
              </Button>
              <Button variant="outline" onClick={() => setShowDecline(false)} disabled={busy}>
                رجوع
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
