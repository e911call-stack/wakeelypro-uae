"use client";

import { Suspense, useState, useRef, useEffect, type ClipboardEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useSession } from "@/lib/session-provider";
import { useLocale } from "@/lib/locale-provider";
import { showToast } from "@/components/ui/toast";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { Scale, KeyRound, Check, ShieldCheck, Mail, ArrowLeft } from "lucide-react";

// Auth model: self-hosted email OTP. The default flow is:
//   1. Enter email → click "Send code" → email arrives with 6-digit code.
//   2. Enter code in 6 boxes → click "Verify" → logged in.
//
// The 6-digit code is generated server-side, stored as SHA-256(code + JWT_SECRET),
// and delivered via Resend (or SMTP). The plain code is never persisted.
// See:
//   - src/lib/email-otp.ts
//   - src/app/api/auth/email-otp/{request,verify}/route.ts
//   - docs/AUTH_DECISIONS.md

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="container-page max-w-md py-16 text-center text-ink-500" />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setUser } = useSession();

  // Default step is "email" — user enters their email address.
  // After they click "Send code", we move to "otp" — 6-digit code entry.
  // (The previous "magic link" default was confusing — see the conversation
  // history. OTP is now the only primary path; magic links are not advertised.)
  const [step, setStep] = useState<"email" | "otp">("email");
  const [mode, setMode] = useState<"CITIZEN" | "LAWYER">("CITIZEN");
  const [email, setEmail] = useState("");
  // 6 boxes — our codes are always 6 digits.
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [loading, setLoading] = useState(false);
  // H3/L9: same-origin only; also honour the `callbackUrl` the middleware sets.
  const redirectTo = safeRedirectPath(searchParams.get("redirect") ?? searchParams.get("callbackUrl"));
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [devCode, setDevCode] = useState<string | null>(null);

  // Guard against the auto-submit firing twice for the same code. Browsers
  // sometimes re-fire onChange after a controlled-input state update
  // (especially during IME composition or programmatic focus shifts),
  // which caused the second verify call to land on an already-consumed
  // code and surface a spurious "Wrong code" toast. The ref tracks whether
  // a submit is in flight OR has already succeeded for the current code.
  const submittingRef = useRef(false);
  const submittedCodeRef = useRef<string | null>(null);

  // Focus the first OTP box when we enter the "otp" step.
  useEffect(() => {
    if (step === "otp") {
      // Slight delay so the inputs have time to mount.
      const id = setTimeout(() => otpRefs.current[0]?.focus(), 50);
      return () => clearTimeout(id);
    }
  }, [step]);

  // Surface URL ?error=… messages as toasts.
  useEffect(() => {
    const error = searchParams.get("error");
    if (error === "missing_code") {
      showToast({ variant: "danger", title: locale === "ar" ? "رابط غير صالح" : "Invalid link" });
    } else if (error === "invalid_code") {
      showToast({
        variant: "danger",
        title: locale === "ar"
          ? "انتهت صلاحية الرمز أو تم استخدامه. اطلب رمزاً جديداً."
          : "Code expired or already used. Request a new one.",
      });
    } else if (error === "not_configured") {
      showToast({ variant: "danger", title: locale === "ar" ? "خدمة تسجيل الدخول غير مهيأة" : "Login service not configured" });
    } else if (error === "callback_failed") {
      showToast({ variant: "danger", title: locale === "ar" ? "فشل تسجيل الدخول. حاول مرة أخرى." : "Login failed. Please try again." });
    } else if (error === "session_stale") {
      showToast({
        variant: "warning",
        title: locale === "ar"
          ? "انتهت جلستك لأسباب أمنية. سجّل دخولك مرة أخرى."
          : "Your session expired for security reasons. Please sign in again.",
      });
    } else if (error === "revoked") {
      showToast({
        variant: "danger",
        title: locale === "ar" ? "تم إلغاء جلستك. سجّل دخولك مرة أخرى." : "Your session was revoked. Please sign in again.",
      });
    }
  }, [searchParams, locale]);

  const sendCode = async () => {
    if (!email || !email.includes("@")) {
      showToast({
        variant: "warning",
        title: locale === "ar" ? "أدخل بريداً إلكترونياً صحيحاً" : "Enter a valid email",
      });
      return;
    }
    setLoading(true);
    setDevCode(null);
    try {
      const res = await fetch("/api/auth/email-otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: mode }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        let msg = locale === "ar" ? "فشل الإرسال" : "Failed to send";
        if (data.error === "rate_limited") {
          msg = locale === "ar"
            ? `محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`
            : `Too many attempts. Try in ${data.retryAfter ?? 60}s.`;
        } else if (data.error === "not_configured") {
          msg = locale === "ar" ? "خدمة تسجيل الدخول غير مهيأة" : "Login service not configured";
        } else if (data.error === "send_failed") {
          // Surface the provider error so the admin understands WHY
          msg = locale === "ar" ? "تعذّر إرسال البريد. تأكد من تأكيد نطاق بريدك في Resend." : "Could not send email. Verify your domain on Resend.";
          if (data.providerError) {
            msg += ` (${data.providerError.slice(0, 100)})`;
          }
        }
        showToast({ variant: "danger", title: msg });
        return;
      }

      // If devCode is returned (only in non-production — see API route),
      // display it. Production never returns devCode so this block is dead.
      if (data.devCode && process.env.NODE_ENV !== "production") {
        setDevCode(data.devCode);
        showToast({
          variant: "info",
          title: locale === "ar" ? "وضع الاختبار: الرمز معروض" : "Dev mode: code displayed",
          description: locale === "ar" ? `الرمز: ${data.devCode}` : `Code: ${data.devCode}`,
        });
      }

      // Success — switch to OTP entry.
      setStep("otp");
      showToast({
        variant: "info",
        title: locale === "ar" ? "تم إرسال الرمز" : "Code sent",
        description: locale === "ar" ? "تحقق من بريدك الإلكتروني" : "Check your email",
      });
    } catch {
      showToast({ variant: "danger", title: locale === "ar" ? "فشل الإرسال" : "Network error" });
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (idx: number, v: string) => {
    const digits = v.replace(/\D/g, "");
    if (!digits) {
      // Allow clearing the current box via empty input.
      const next = [...otp];
      next[idx] = "";
      setOtp(next);
      // Reset the submitted-code ref so a future edit can re-submit.
      submittedCodeRef.current = null;
      return;
    }
    const next = [...otp];
    // Support paste — distribute digits across remaining boxes.
    for (let i = 0; i < digits.length && idx + i < otp.length; i++) {
      next[idx + i] = digits[i];
    }
    setOtp(next);
    otpRefs.current[Math.min(idx + digits.length, otp.length - 1)]?.focus();

    // Auto-submit when all 6 digits are filled AND the code differs from
    // what we already submitted (the submittingRef guard inside verifyCodeWith
    // also catches duplicate fires, but this extra check avoids even queueing
    // a redundant fetch).
    if (next.every((d) => d !== "") && next.join("").length === 6) {
      const code = next.join("");
      if (submittedCodeRef.current !== code && !submittingRef.current) {
        // Slight delay so setOtp has time to flush before verify reads it.
        setTimeout(() => verifyCodeWith(code), 50);
      }
    }
  };

  const handleOtpPaste = (idx: number, e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    handleOtpChange(idx, e.clipboardData.getData("text"));
  };

  const verifyCode = async () => {
    const code = otp.join("");
    if (code.length !== 6) {
      showToast({
        variant: "warning",
        title: locale === "ar" ? "أدخل الرمز كاملاً (6 أرقام)" : "Enter the full 6-digit code",
      });
      return;
    }
    await verifyCodeWith(code);
  };

  // Helper to verify with an explicit code (used by auto-submit + manual submit).
  // The submittingRef + submittedCodeRef guards prevent the double-fire bug:
  //   - If auto-submit already kicked off a request for this exact code, skip.
  //   - If a request is currently in flight, skip.
  //   - If a request already succeeded (submittedCodeRef === code), skip.
  const verifyCodeWith = async (code: string) => {
    if (code.length !== 6) return;
    if (submittingRef.current) return;
    if (submittedCodeRef.current === code) return;
    submittingRef.current = true;
    submittedCodeRef.current = code;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: code, role: mode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Reset the refs so the user can retry after editing the boxes.
        submittedCodeRef.current = null;
        let msg = locale === "ar" ? "رمز خاطئ" : "Wrong code";
        if (data.error === "too_many_attempts") {
          msg = locale === "ar"
            ? "محاولات كثيرة خاطئة. اطلب رمزاً جديداً."
            : "Too many wrong attempts. Request a new code.";
        } else if (data.error === "rate_limited") {
          msg = locale === "ar"
            ? `محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`
            : `Too many attempts. Try in ${data.retryAfter ?? 60}s.`;
        }
        showToast({ variant: "danger", title: msg });
        setOtp(["", "", "", "", "", ""]);
        otpRefs.current[0]?.focus();
        return;
      }
      // Success — keep the refs set so any straggling onChange events
      // don't fire a second verify call (which would 401 because the
      // code is now consumed).
      setUser({
        id: data.user.id,
        name: data.user.name,
        role: data.user.role ?? mode,
        phone: data.user.phone ?? "",
        lawyerId: data.user.lawyerId,
        // OTP success proves email ownership; carry the gate claim into the
        // client store so verified-only UI (e.g. concierge) shows immediately.
        isVerified: data.user.isVerified ?? true,
      });
      showToast({ variant: "success", title: locale === "ar" ? "مرحباً بك" : "Welcome" });
      const target = data.user.role === "ADMIN"
        ? "/admin"
        : data.user.role === "LAWYER"
        ? "/lawyer/dashboard"
        : "/dashboard";
      // ADMINs always land in the admin console. A stale ?redirect=/dashboard
      // (e.g. left over from a pre-login bounce off a protected page) used to
      // override the role-based target and dump an ADMIN on the citizen
      // dashboard — which read as "the superadmin logged in as a normal user".
      router.push(data.user.role === "ADMIN" ? target : redirectTo ?? target);
    } catch {
      submittedCodeRef.current = null;
      showToast({ variant: "danger", title: locale === "ar" ? "فشل التحقق" : "Verification failed" });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="container-page max-w-md py-16">
      <div className="mb-8 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <Scale className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-ink-900">
          {t.auth.loginTitle}
        </h1>
        <p className="mt-1 text-sm text-ink-600">{t.auth.loginSubtitle}</p>
      </div>

      <Card>
        <CardBody>
          {step === "email" && (
            <div className="space-y-5">
              {/* Role toggle — Citizen vs Lawyer */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-ink-50 p-1">
                <button
                  type="button"
                  onClick={() => setMode("CITIZEN")}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    mode === "CITIZEN"
                      ? "bg-white text-ink-900 shadow-sm"
                      : "text-ink-600 hover:text-ink-900"
                  }`}
                >
                  {t.auth.asUser}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("LAWYER")}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    mode === "LAWYER"
                      ? "bg-white text-ink-900 shadow-sm"
                      : "text-ink-600 hover:text-ink-900"
                  }`}
                >
                  {t.auth.asLawyer}
                </button>
              </div>

              <Field label={t.auth.emailLabel} required>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        sendCode();
                      }
                    }}
                    placeholder={t.auth.emailPlaceholder}
                    className="ps-9"
                    autoComplete="email"
                    inputMode="email"
                  />
                </div>
              </Field>

              <Alert variant="info">
                <div className="text-xs">
                  {locale === "ar"
                    ? "سيرسل لك النظام رمزاً مكوّناً من 6 أرقام إلى بريدك الإلكتروني. الرمز صالح لمدة 10 دقائق. إذا لم يكن لديك حساب، سيتم إنشاؤه تلقائياً عند التحقق."
                    : "We'll send a 6-digit code to your email. The code is valid for 10 minutes. If you don't have an account, one will be created automatically when you verify."}
                </div>
              </Alert>

              <Button
                onClick={sendCode}
                loading={loading}
                className="w-full"
                size="lg"
                icon={<Mail className="h-4 w-4" />}
              >
                {locale === "ar" ? "أرسل الرمز" : "Send code"}
              </Button>

              <Alert variant="info">
                <div className="text-xs">
                  {locale === "ar"
                    ? "بالمتابعة، أنت توافق على شروط الاستخدام وسياسة الخصوصية."
                    : "By continuing, you agree to our Terms and Privacy Policy."}
                </div>
              </Alert>
            </div>
          )}

          {step === "otp" && (
            <div className="space-y-5">
              <div className="text-center">
                <Badge tone="info" icon={<KeyRound className="h-3 w-3" />}>
                  {email}
                </Badge>
                <h2 className="mt-3 text-lg font-bold text-ink-900">
                  {t.auth.otpTitle}
                </h2>
                <p className="mt-1 text-sm text-ink-500">{t.auth.otpSubtitle}</p>
              </div>

              {devCode && process.env.NODE_ENV !== "production" && (
                <Alert variant="info">
                  <div className="text-center">
                    <p className="text-xs font-semibold text-blue-700">
                      {locale === "ar" ? "وضع الاختبار — الرمز:" : "Dev mode — Code:"}
                    </p>
                    <p className="mt-1 text-2xl font-bold tracking-widest text-blue-900">{devCode}</p>
                  </div>
                </Alert>
              )}

              <div className="flex justify-center gap-2" dir="ltr">
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { otpRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onPaste={(e) => handleOtpPaste(i, e)}
                    onKeyDown={(e) => {
                      if (e.key === "Backspace" && !digit && i > 0) {
                        otpRefs.current[i - 1]?.focus();
                      } else if (e.key === "Enter" && otp.every((d) => d !== "")) {
                        verifyCode();
                      }
                    }}
                    disabled={loading}
                    className="h-14 w-10 rounded-xl border border-ink-300 bg-white text-center text-2xl font-bold text-ink-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-50"
                  />
                ))}
              </div>

              <Button
                onClick={verifyCode}
                loading={loading}
                className="w-full"
                size="lg"
                icon={<Check className="h-4 w-4" />}
                disabled={otp.some((d) => d === "")}
              >
                {t.auth.verify}
              </Button>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setOtp(["", "", "", "", "", ""]);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-ink-600 hover:text-ink-900"
                >
                  <ArrowLeft className="h-3 w-3" />
                  {locale === "ar" ? "تغيير البريد الإلكتروني" : "Change email"}
                </button>
                <button
                  type="button"
                  onClick={sendCode}
                  disabled={loading}
                  className="font-semibold text-brand-700 hover:underline disabled:opacity-50"
                >
                  {t.auth.resend}
                </button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <div className="mt-6 flex items-center justify-center gap-2 text-xs text-ink-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
        {locale === "ar"
          ? "تسجيل آمن عبر البريد الإلكتروني"
          : "Secure login via email"}
      </div>

      <div className="mt-4 text-center text-sm text-ink-600">
        {locale === "ar" ? "ليس لديك حساب؟" : "Don't have an account?"}{" "}
        <Link
          href={redirectTo ? `/auth/register?redirect=${encodeURIComponent(redirectTo)}` : "/auth/register"}
          className="font-semibold text-brand-600 hover:underline"
        >
          {locale === "ar" ? "أنشئ حساباً جديداً" : "Sign up"}
        </Link>
      </div>

      <div className="mt-4 text-center text-xs text-ink-500">
        {locale === "ar" ? "لغة الواجهة:" : "Interface language:"}{" "}
        <button
          type="button"
          onClick={() => setLocale(locale === "ar" ? "en" : "ar")}
          className="font-semibold text-brand-700 hover:underline"
        >
          {locale === "ar" ? "English" : "العربية"}
        </button>
      </div>
    </div>
  );
}
