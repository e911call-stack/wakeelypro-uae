"use client";

/**
 * Registration page — collects user details BEFORE sending the OTP, so that
 * when the email is verified we can create a proper User row (with the
 * user's real name, not the email-split fallback) and (for LAWYER) a proper
 * LawyerProfile (with the attorney's real bar number / specialties / cities,
 * not a PENDING-xxxxxxxx placeholder).
 *
 * Flow:
 *   1. User picks role (Citizen / Attorney) and fills the form.
 *   2. POST /api/auth/register with the captured details.
 *      - Server signs them into a 10-minute `lnp.pending_reg` cookie.
 *      - Server sends the OTP email (via Resend).
 *   3. UI switches to the 6-box OTP entry step.
 *   4. User enters the code → POST /api/auth/email-otp/verify.
 *      - Server reads the pending cookie, creates the User (+ LawyerProfile)
 *        with the captured data, issues the session cookie, clears pending cookie.
 *   5. UI redirects to the role-appropriate landing page.
 */
import {Suspense, useState, useRef, useEffect} from "react";
import Link from "next/link";
import {useRouter, useSearchParams} from "next/navigation";
import {Card, CardBody} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Field, Input, Label} from "@/components/ui/input";
import {Alert} from "@/components/ui/alert";
import {Badge} from "@/components/ui/badge";
import {useLocale} from "@/lib/locale-provider";
import {useSession} from "@/lib/session-provider";
import {showToast} from "@/components/ui/toast";
import {safeRedirectPath} from "@/lib/safe-redirect";
import {Scale, Mail, User as UserIcon, Briefcase, ShieldCheck, CheckCircle2, Loader2} from "lucide-react";

const SPECIALTIES = [
  { value: "labor", labelAr: "قانون العمل", labelEn: "Labor" },
  { value: "rental", labelAr: "قانون الإيجار", labelEn: "Rental" },
  { value: "criminal", labelAr: "قضايا جنائية", labelEn: "Criminal" },
  { value: "family", labelAr: "قانون الأسرة", labelEn: "Family" },
  { value: "commercial", labelAr: "قانون تجاري", labelEn: "Commercial" },
  { value: "traffic", labelAr: "المرور", labelEn: "Traffic" },
  { value: "consumer", labelAr: "حماية المستهلك", labelEn: "Consumer" },
] as const;

const CITIES = [
  { value: "Dubai", labelAr: "دبي", labelEn: "Dubai" },
  { value: "Abu Dhabi", labelAr: "أبوظبي", labelEn: "Abu Dhabi" },
  { value: "Sharjah", labelAr: "الشارقة", labelEn: "Sharjah" },
  { value: "Ajman", labelAr: "عجمان", labelEn: "Ajman" },
  { value: "Fujairah", labelAr: "الفجيرة", labelEn: "Fujairah" },
  { value: "Ras Al Khaimah", labelAr: "رأس الخيمة", labelEn: "Ras Al Khaimah" },
  { value: "Umm Al Quwain", labelAr: "أم القيوين", labelEn: "Umm Al Quwain" },
  { value: "Al Ain", labelAr: "العين", labelEn: "Al Ain" },
] as const;

type Role = "CITIZEN" | "LAWYER";

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="container-page max-w-md py-16 text-center text-ink-500" />}>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const { locale } = useLocale();
  const { setUser } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const redirectTo = safeRedirectPath(searchParams.get("redirect") ?? searchParams.get("callbackUrl"));

  // Step 1: form entry. Step 2: OTP entry (after email sent).
  const [step, setStep] = useState<"form" | "otp">("form");
  const [role, setRole] = useState<Role>("CITIZEN");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Common fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Attorney-only fields
  const [barNumber, setBarNumber] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [bio, setBio] = useState("");

  // OTP entry (6 boxes)
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);
  const submittingRef = useRef(false);
  const submittedCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (step === "otp") {
      const id = setTimeout(() => otpRefs.current[0]?.focus(), 50);
      return () => clearTimeout(id);
    }
  }, [step]);

  const toggleSpecialty = (val: string) => {
    setSpecialties((prev) => prev.includes(val) ? prev.filter((s) => s !== val) : [...prev, val]);
  };
  const toggleCity = (val: string) => {
    setCities((prev) => prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]);
  };

  // ── Submit registration form → /api/auth/register ────────────────────────
  async function submitForm() {
    setError(null);
    // Basic client-side validation; the server does the authoritative zod check.
    if (!name.trim() || name.trim().length < 2) {
      setError(t("الرجاء إدخال الاسم الكامل", "Please enter your full name"));
      return;
    }
    if (!email.includes("@")) {
      setError(t("الرجاء إدخال بريد إلكتروني صحيح", "Please enter a valid email"));
      return;
    }
    if (role === "LAWYER") {
      if (!barNumber.trim() || barNumber.trim().length < 3) {
        setError(t("الرجاء إدخال رقم الترخيص المهني", "Please enter your licence number"));
        return;
      }
      if (specialties.length === 0) {
        setError(t("الرجاء اختيار تخصص واحد على الأقل", "Select at least one specialty"));
        return;
      }
      if (cities.length === 0) {
        setError(t("الرجاء اختيار مدينة واحدة على الأقل", "Select at least one city"));
        return;
      }
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          name,
          phone: phone || undefined,
          role,
          ...(role === "LAWYER"
            ? {
                lawyerProfile: {
                  barNumber,
                  specialties,
                  cities,
                  yearsExperience: parseInt(yearsExperience, 10) || 0,
                  bio: bio || undefined,
                },
              }
            : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        // Map server error codes to user-facing Arabic + English messages.
        let msg: string;
        switch (data.error) {
          case "already_registered":
            msg = isAr
              ? "هذا البريد مسجّل بالفعل. حاول تسجيل الدخول بدلاً من ذلك."
              : "This email is already registered. Try signing in instead.";
            // Offer a direct link to login.
            setError(msg);
            setLoading(false);
            // Auto-redirect to login after 2s so the user isn't stuck.
            setTimeout(() => router.push("/auth/login?redirect=/dashboard"), 2000);
            return;
          case "bar_number_in_use":
            msg = isAr
              ? "رقم الترخيص المهني مستخدم بالفعل. تواصل مع الإدارة إذا كنت تعتقد أن هذا خطأ."
              : "Bar number already in use. Contact support if you believe this is an error.";
            break;
          case "rate_limited":
            msg = isAr
              ? `محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`
              : `Too many attempts. Try in ${data.retryAfter ?? 60}s.`;
            break;
          case "not_configured":
            msg = isAr ? "خدمة البريد غير مهيأة. تواصل مع الإدارة." : "Email service not configured. Contact support.";
            break;
          case "send_failed":
            msg = isAr
              ? "تعذّر إرسال البريد. تحقق من صحة البريد أو تواصل مع الإدارة."
              : "Could not send email. Verify the address or contact support.";
            if (data.providerError) msg += ` (${data.providerError.slice(0, 100)})`;
            break;
          default:
            msg = data.error || (isAr ? "فشل التسجيل" : "Registration failed");
        }
        setError(msg);
        return;
      }

      // Success — switch to OTP entry step.
      setStep("otp");
      showToast({
        variant: "info",
        title: isAr ? "تم إرسال الرمز" : "Code sent",
        description: isAr ? "تحقق من بريدك الإلكتروني" : "Check your email",
      });
    } catch {
      setError(t("خطأ في الشبكة. حاول مرة أخرى.", "Network error. Try again."));
    } finally {
      setLoading(false);
    }
  }

  // ── OTP entry handlers ───────────────────────────────────────────────────
  function handleOtpChange(idx: number, v: string) {
    const digits = v.replace(/\D/g, "");
    if (!digits) {
      const next = [...otp];
      next[idx] = "";
      setOtp(next);
      return;
    }
    // Allow paste of the full code into any box.
    if (digits.length > 1) {
      const arr = digits.slice(0, 6).split("");
      while (arr.length < 6) arr.push("");
      setOtp(arr);
      otpRefs.current[Math.min(arr.length, 5)]?.focus();
      return;
    }
    const next = [...otp];
    next[idx] = digits;
    setOtp(next);
    // Auto-advance to next box.
    if (idx < 5 && digits) {
      otpRefs.current[idx + 1]?.focus();
    }
    // Auto-submit when all 6 are filled.
    if (idx === 5 || (digits && next.every((d, i) => i <= idx || d))) {
      const full = next.join("");
      if (full.length === 6 && !submittingRef.current) {
        submitOtp(full);
      }
    }
  }

  function handleOtpKeydown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otp[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    }
  }

  async function submitOtp(code: string) {
    if (submittingRef.current) return;
    if (submittedCodeRef.current === code) return;
    submittingRef.current = true;
    submittedCodeRef.current = code;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: code, role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        let msg = isAr ? "رمز غير صحيح" : "Invalid code";
        if (data.error === "too_many_attempts") {
          msg = isAr ? "محاولات كثيرة. اطلب رمزاً جديداً." : "Too many attempts. Request a new code.";
        } else if (data.error === "rate_limited") {
          msg = isAr
            ? `محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`
            : `Too many attempts. Try in ${data.retryAfter ?? 60}s.`;
        }
        setError(msg);
        // Reset the boxes so the user can try again.
        setOtp(["", "", "", "", "", ""]);
        otpRefs.current[0]?.focus();
        return;
      }
      // Success — set the session and redirect.
      if (data.user) {
        setUser(data.user);
      }
      showToast({
        variant: "success",
        title: isAr
          ? (data.isNewRegistration ? "تم إنشاء حسابك" : "تم تسجيل الدخول")
          : (data.isNewRegistration ? "Account created" : "Signed in"),
      });
      // Redirect to role-appropriate landing page.
      const dest = data.user?.role === "LAWYER" ? "/dashboard/lawyer" : redirectTo || "/dashboard";
      router.push(dest);
    } catch {
      setError(t("خطأ في الشبكة. حاول مرة أخرى.", "Network error. Try again."));
    } finally {
      setLoading(false);
      submittingRef.current = false;
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-50/40 to-white py-10">
      <div className="container-page max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-600 text-white shadow-lg">
            <Scale className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-ink-900">
            {t("إنشاء حساب جديد", "Create your account")}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {t("سجّل كمواطن أو محامٍ للوصول إلى منصة ويكيلي برو.", "Sign up as a citizen or attorney to access WakeelyPro.")}
          </p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-sm font-bold text-brand-700">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t("التسجيل مجاني — لا حاجة لبطاقة ائتمان", "Registration is free — no credit card required")}
          </p>
        </div>

        <Card>
          <CardBody className="space-y-5">
            {error && (
              <Alert variant="danger" title={t("خطأ", "Error")}>
                {error}
              </Alert>
            )}

            {step === "form" ? (
              <>
                {/* Role selector */}
                <div>
                  <Label>{t("نوع الحساب", "Account type")}</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole("CITIZEN")}
                      className={`flex flex-col items-center gap-1 rounded-xl border-2 p-3 transition-colors ${
                        role === "CITIZEN"
                          ? "border-brand-500 bg-brand-50 text-brand-800"
                          : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
                      }`}
                    >
                      <UserIcon className="h-5 w-5" />
                      <span className="text-sm font-semibold">{t("مواطن", "Citizen")}</span>
                      <span className="text-xs text-ink-500">{t("للحصول على التحليل القانوني", "For legal analysis")}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole("LAWYER")}
                      className={`flex flex-col items-center gap-1 rounded-xl border-2 p-3 transition-colors ${
                        role === "LAWYER"
                          ? "border-brand-500 bg-brand-50 text-brand-800"
                          : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
                      }`}
                    >
                      <Briefcase className="h-5 w-5" />
                      <span className="text-sm font-semibold">{t("محامٍ", "Attorney")}</span>
                      <span className="text-xs text-ink-500">{t("لتقديم الخدمات القانونية", "To offer legal services")}</span>
                    </button>
                  </div>
                  {role === "LAWYER" && (
                    <p className="mt-2 flex items-center gap-1 text-xs text-amber-700">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {t("حساب المحامي يحتاج توثيق الإدارة قبل النشر.", "Attorney accounts require admin verification before going live.")}
                    </p>
                  )}
                </div>

                {/* Common fields */}
                <Field label={t("الاسم الكامل", "Full name")} required htmlFor="name">
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isAr ? "مثال: أحمد محمد" : "e.g. Ahmad Mohammad"}
                    autoComplete="name"
                  />
                </Field>

                <Field label={t("البريد الإلكتروني", "Email")} required htmlFor="email" hint={t("سنرسل رمز التحقق إلى هذا البريد.", "We'll send a verification code here.")}>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    dir="ltr"
                  />
                </Field>

                <Field label={t("رقم الهاتف (اختياري)", "Phone (optional)")} htmlFor="phone" hint={t("للتواصل بخصوص الاستشارات.", "For consultation follow-up.")}>
                  <Input
                    id="phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+9717XXXXXXXX"
                    autoComplete="tel"
                    dir="ltr"
                  />
                </Field>

                {/* Attorney-only fields */}
                {role === "LAWYER" && (
                  <div className="space-y-4 rounded-xl border border-ink-200 bg-ink-50/30 p-4">
                    <div className="flex items-center gap-2">
                      <Badge tone="info" icon={<Briefcase className="h-3.5 w-3.5" />}>
                        {t("بيانات المحامي", "Attorney details")}
                      </Badge>
                    </div>

                    <Field label={t("رقم الترخيص المهني", "Licence number")} required htmlFor="barNumber">
                      <Input
                        id="barNumber"
                        value={barNumber}
                        onChange={(e) => setBarNumber(e.target.value)}
                        placeholder={isAr ? "مثال: 1234/2024" : "e.g. 1234/2024"}
                        dir="ltr"
                      />
                    </Field>

                    <Field label={t("سنوات الخبرة", "Years of experience")} htmlFor="yrs">
                      <Input
                        id="yrs"
                        type="number"
                        min={0}
                        max={80}
                        value={yearsExperience}
                        onChange={(e) => setYearsExperience(e.target.value)}
                        placeholder="5"
                        dir="ltr"
                      />
                    </Field>

                    <div>
                      <Label required>{t("التخصصات", "Specialties")}</Label>
                      <div className="flex flex-wrap gap-2">
                        {SPECIALTIES.map((s) => {
                          const active = specialties.includes(s.value);
                          return (
                            <button
                              key={s.value}
                              type="button"
                              onClick={() => toggleSpecialty(s.value)}
                              className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? "border-brand-500 bg-brand-50 text-brand-800"
                                  : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
                              }`}
                            >
                              {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                              {isAr ? s.labelAr : s.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <Label required>{t("المدن", "Cities")}</Label>
                      <div className="flex flex-wrap gap-2">
                        {CITIES.map((c) => {
                          const active = cities.includes(c.value);
                          return (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => toggleCity(c.value)}
                              className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? "border-brand-500 bg-brand-50 text-brand-800"
                                  : "border-ink-200 bg-white text-ink-700 hover:bg-ink-50"
                              }`}
                            >
                              {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                              {isAr ? c.labelAr : c.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <Field label={t("نبذة تعريفية (اختياري)", "Bio (optional)")} htmlFor="bio">
                      <Input
                        id="bio"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder={isAr ? "خبرة مختصرة في مجال القانون..." : "Brief legal background..."}
                      />
                    </Field>
                  </div>
                )}

                <Button
                  className="w-full"
                  size="lg"
                  onClick={submitForm}
                  disabled={loading}
                  icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                >
                  {loading
                    ? (isAr ? "جاري الإرسال..." : "Sending...")
                    : (isAr ? "إرسال رمز التحقق" : "Send verification code")}
                </Button>

                <p className="text-center text-sm text-ink-600">
                  {t("لديك حساب بالفعل؟", "Already have an account?")}{" "}
                  <Link
                    href={redirectTo ? `/auth/login?redirect=${encodeURIComponent(redirectTo)}` : "/auth/login"}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    {t("تسجيل الدخول", "Sign in")}
                  </Link>
                </p>
              </>
            ) : (
              <>
                {/* OTP entry step */}
                <div className="text-center">
                  <Badge tone="info" icon={<Mail className="h-3 w-3" />}>
                    {email}
                  </Badge>
                  <h2 className="mt-3 text-lg font-bold text-ink-900">
                    {t("أدخل رمز التحقق", "Enter the verification code")}
                  </h2>
                  <p className="mt-1 text-sm text-ink-500">
                    {t("أرسلنا رمزاً مكوّناً من 6 أرقام إلى بريدك الإلكتروني.", "We sent a 6-digit code to your email.")}
                  </p>
                </div>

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
                      onKeyDown={(e) => handleOtpKeydown(i, e)}
                      disabled={loading}
                      className="h-12 w-12 rounded-xl border border-ink-300 bg-white text-center text-xl font-bold text-ink-900 transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  ))}
                </div>

                <Button
                  className="w-full"
                  size="lg"
                  onClick={() => otp.join("").length === 6 && submitOtp(otp.join(""))}
                  disabled={loading || otp.join("").length !== 6}
                  icon={loading ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
                >
                  {loading
                    ? (isAr ? "جاري التحقق..." : "Verifying...")
                    : (isAr ? "تحقق" : "Verify")}
                </Button>

                <button
                  type="button"
                  onClick={() => { setStep("form"); setOtp(["", "", "", "", "", ""]); setError(null); }}
                  className="w-full text-center text-sm text-ink-500 hover:text-ink-700 hover:underline"
                >
                  {t("العودة لتعديل البيانات", "Back to edit details")}
                </button>
              </>
            )}
          </CardBody>
        </Card>

        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-ink-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          {t("بياناتك محمية وفقاً لسياسة الخصوصية.", "Your data is protected per our privacy policy.")}
        </p>
      </div>
    </div>
  );
}
