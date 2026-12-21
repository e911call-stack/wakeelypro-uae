"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle, BadgeCheck, KeyRound, Loader2, Mail, Phone, Scale, ShieldCheck, User } from "lucide-react";
import { useLocale } from "@/lib/locale-provider";
import { useSession } from "@/lib/session-provider";
import { safeRedirectPath } from "@/lib/safe-redirect";

const SPECIALTIES = ["labor", "rental", "criminal", "family", "commercial", "traffic", "consumer"] as const;
const SPECIALTY_LABELS: Record<string, { ar: string; en: string }> = {
  labor: { ar: "عمل", en: "Labor" },
  rental: { ar: "إيجار", en: "Rental" },
  criminal: { ar: "جنائي", en: "Criminal" },
  family: { ar: "أسرة", en: "Family" },
  commercial: { ar: "تجاري", en: "Commercial" },
  traffic: { ar: "مرور", en: "Traffic" },
  consumer: { ar: "مستهلك", en: "Consumer" },
};
const CITIES = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Fujairah", "Ras Al Khaimah", "Umm Al Quwain", "Al Ain"] as const;
const CITY_LABELS: Record<string, { ar: string; en: string }> = {
  Dubai: { ar: "دبي", en: "Dubai" },
  "Abu Dhabi": { ar: "أبوظبي", en: "Abu Dhabi" },
  Sharjah: { ar: "الشارقة", en: "Sharjah" },
  Ajman: { ar: "عجمان", en: "Ajman" },
  Fujairah: { ar: "الفجيرة", en: "Fujairah" },
  "Ras Al Khaimah": { ar: "رأس الخيمة", en: "Ras Al Khaimah" },
  "Umm Al Quwain": { ar: "أم القيوين", en: "Umm Al Quwain" },
  "Al Ain": { ar: "العين", en: "Al Ain" },
};

type Role = "CITIZEN" | "LAWYER";
type Tab = "register" | "login";
type Step = "form" | "otp";
type SplashPhase = "show" | "fade" | "gone";

const inputCls =
  "w-full rounded-xl border border-ink-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
const labelCls = "mb-1 block text-sm font-medium text-ink-700";

function landingTarget(callback: string | null, role: string): string {
  return (
    callback ??
    (role === "ADMIN" ? "/admin" : role === "LAWYER" ? "/lawyer/dashboard" : "/dashboard")
  );
}

export function GateClient() {
  const { locale } = useLocale();
  const tr = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const searchParams = useSearchParams();
  const { setUser, user: sessionUser } = useSession();

  const callback = useMemo(() => {
    const raw = searchParams.get("callbackUrl") ?? searchParams.get("redirect");
    const safe = safeRedirectPath(raw);
    // Never bounce back into the gate itself (loop after login).
    return safe && safe !== "/gate" ? safe : null;
  }, [searchParams]);

  // Already verified (e.g. OTP succeeded but navigation was interrupted, or
  // the user revisits /gate while logged in): leave immediately instead of
  // stranding them on the popup with a logged-in header.
  useEffect(() => {
    if (sessionUser?.isVerified) {
      window.location.replace(landingTarget(callback, sessionUser.role));
    }
  }, [sessionUser, callback]);

  // ── Splash: brand screen for ~2s, then fade out to the form ──────────
  const [splash, setSplash] = useState<SplashPhase>("show");
  const [progress, setProgress] = useState(false);
  const [splashMs, setSplashMs] = useState(2000);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = reduced ? 300 : 2000;
    setSplashMs(hold);
    const raf = requestAnimationFrame(() => setProgress(true));
    const t1 = setTimeout(() => setSplash("fade"), hold);
    const t2 = setTimeout(() => setSplash("gone"), hold + 500);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // ── Form state ─────────────────────────────────────────────────────────
  const [tab, setTab] = useState<Tab>("register");
  const [step, setStep] = useState<Step>("form");
  const [role, setRole] = useState<Role>("CITIZEN");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [barNumber, setBarNumber] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [devHint, setDevHint] = useState("");

  const toggleIn = (list: string[], v: string, set: (next: string[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const fail = (msg: string) => setError(msg);

  async function requestCode() {
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail.includes("@")) {
      fail(tr("أدخل بريداً إلكترونياً صحيحاً", "Enter a valid email address"));
      return;
    }
    setEmail(cleanEmail);
    setBusy(true);
    try {
      if (tab === "register") {
        if (name.trim().length < 2) {
          fail(tr("أدخل الاسم الكامل", "Enter your full name"));
          return;
        }
        if (role === "LAWYER") {
          if (barNumber.trim().length < 3) {
            fail(tr("أدخل رقم النقابة", "Enter your bar number"));
            return;
          }
          if (specialties.length === 0) {
            fail(tr("اختر تخصصاً واحداً على الأقل", "Select at least one specialty"));
            return;
          }
          if (cities.length === 0) {
            fail(tr("اختر مدينة واحدة على الأقل", "Select at least one city"));
            return;
          }
          const yrs = Number(yearsExperience);
          if (!Number.isInteger(yrs) || yrs < 0 || yrs > 80) {
            fail(tr("أدخل سنوات الخبرة", "Enter your years of experience"));
            return;
          }
        }
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: cleanEmail,
            name: name.trim(),
            phone: phone.trim() || undefined,
            role,
            ...(role === "LAWYER"
              ? {
                  lawyerProfile: {
                    barNumber: barNumber.trim(),
                    specialties,
                    cities,
                    yearsExperience: Number(yearsExperience),
                    languages: ["ar"],
                  },
                }
              : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.error === "already_registered") {
            setTab("login");
            fail(tr("هذا البريد مسجّل مسبقاً — سجّل الدخول بدلاً من إنشاء حساب", "This email is already registered — log in instead"));
          } else if (data.error === "rate_limited") {
            fail(tr(`محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`, `Too many attempts. Try again in ${data.retryAfter ?? 60}s.`));
          } else {
            fail(tr("تعذّر إرسال الرمز. تحقق من البيانات وحاول مجدداً.", "Could not send the code. Check your details and try again."));
          }
          return;
        }
        if (data.devCode) setDevHint(String(data.devCode));
      } else {
        const res = await fetch("/api/auth/email-otp/request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, role }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.error === "rate_limited") {
            fail(tr(`محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`, `Too many attempts. Try again in ${data.retryAfter ?? 60}s.`));
          } else {
            fail(tr("تعذّر إرسال الرمز. تحقق من البريد وحاول مجدداً.", "Could not send the code. Check your email and try again."));
          }
          return;
        }
        if (data.devCode) setDevHint(String(data.devCode));
      }
      setStep("otp");
      setCode("");
    } catch {
      fail(tr("حدث خطأ في الاتصال. حاول مجدداً.", "Connection error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!/^\d{6,8}$/.test(code.trim())) {
      fail(tr("أدخل الرمز المكوّن من 6 أرقام", "Enter the 6-digit code"));
      return;
    }
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/email-otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), token: code.trim(), role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        if (data.error === "too_many_attempts") {
          fail(tr("محاولات كثيرة خاطئة. اطلب رمزاً جديداً.", "Too many wrong attempts. Request a new code."));
          setStep("form");
        } else if (data.error === "rate_limited") {
          fail(tr(`محاولات كثيرة. حاول بعد ${data.retryAfter ?? 60} ثانية.`, `Too many attempts. Try again in ${data.retryAfter ?? 60}s.`));
        } else {
          fail(tr("رمز غير صحيح. تحقق وحاول مجدداً.", "Wrong code. Check it and try again."));
        }
        return;
      }
      setUser({
        id: data.user.id,
        name: data.user.name,
        role: data.user.role,
        phone: data.user.phone ?? "",
        email: data.user.email,
        lawyerId: data.user.lawyerId,
        isVerified: true,
      });
      // Hard navigation, deliberately NOT a soft push followed by refresh:
      // refreshing racing the pending navigation left users stuck on /gate
      // after a successful OTP (cookie set, header logged in, popup still
      // visible). A full load guarantees middleware sees the new cookie and
      // the target renders authenticated, immediately.
      window.location.href = landingTarget(callback, data.user.role);
    } catch {
      fail(tr("حدث خطأ في الاتصال. حاول مجدداً.", "Connection error. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative grid min-h-[70vh] place-items-center overflow-hidden px-4 py-10">
      {/* Splash / landing background */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-brand-700 via-brand-600 to-ink-900" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 bg-white/10 backdrop-blur-[2px]" aria-hidden="true" />

      {/* Access card (revealed after the splash) */}
      <div
        className={`relative z-10 w-full max-w-md transition-opacity duration-500 ${splash === "show" ? "invisible opacity-0" : "visible opacity-100"}`}
      >
        <div className="rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
          <div className="mb-1 flex items-center justify-center gap-2 text-center">
            <Scale className="h-6 w-6 text-brand-700" aria-hidden="true" />
            <h1 className="text-xl font-extrabold text-ink-900">
              {tr("مرحباً بك في WakeelyPro", "Welcome to WakeelyPro")}
            </h1>
          </div>
          <p className="mb-5 text-center text-sm text-ink-600">
            {tr(
              "الوصول للمحتوى للمستخدمين المسجّلين فقط. سجّل بحساب جديد أو دخّل بحسابك الحالي — سنرسل رمز تحقق لبريدك الإلكتروني.",
              "Content is for registered users only. Create an account or log in — we'll email you a verification code.",
            )}
          </p>

          {error && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {step === "form" ? (
            <>
              {/* Tabs */}
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-ink-100 p-1" role="tablist" aria-label={tr("طريقة الدخول", "Access method")}>
                {(
                  [
                    { id: "register" as Tab, ar: "إنشاء حساب", en: "Create account" },
                    { id: "login" as Tab, ar: "تسجيل الدخول", en: "Log in" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === t.id}
                    onClick={() => {
                      setTab(t.id);
                      setError("");
                    }}
                    className={`rounded-lg px-3 py-2 text-sm font-bold transition-colors ${tab === t.id ? "bg-white text-ink-900 shadow" : "text-ink-500 hover:text-ink-700"}`}
                  >
                    {tr(t.ar, t.en)}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void requestCode();
                }}
                className="space-y-4"
              >
                {tab === "register" && (
                  <div>
                    <label htmlFor="gate-name" className={labelCls}>{tr("الاسم الكامل", "Full name")}</label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 start-3" aria-hidden="true" />
                      <input id="gate-name" className={`${inputCls} ps-10`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="gate-email" className={labelCls}>{tr("البريد الإلكتروني", "Email address")}</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 start-3" aria-hidden="true" />
                    <input id="gate-email" type="email" dir="ltr" className={`${inputCls} ps-10 text-left`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
                  </div>
                </div>

                {tab === "register" && (
                  <div>
                    <label htmlFor="gate-phone" className={labelCls}>{tr("رقم الهاتف (اختياري)", "Phone (optional)")}</label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 start-3" aria-hidden="true" />
                      <input id="gate-phone" type="tel" dir="ltr" className={`${inputCls} ps-10 text-left`} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
                    </div>
                  </div>
                )}

                <div>
                  <span className={labelCls}>{tr("نوع الحساب", "Account type")}</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: "CITIZEN" as Role, ar: "مواطن / مستخدم", en: "Citizen / User" },
                        { id: "LAWYER" as Role, ar: "محامٍ", en: "Lawyer" },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        aria-pressed={role === r.id}
                        onClick={() => setRole(r.id)}
                        className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition-colors ${role === r.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 bg-white text-ink-600 hover:border-brand-300"}`}
                      >
                        {tr(r.ar, r.en)}
                      </button>
                    ))}
                  </div>
                </div>

                {role === "LAWYER" && (
                  <div className="space-y-4 rounded-2xl bg-ink-50/70 p-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="gate-bar" className={labelCls}>{tr("رقم النقابة", "Bar number")}</label>
                        <input id="gate-bar" dir="ltr" className={`${inputCls} text-left`} value={barNumber} onChange={(e) => setBarNumber(e.target.value)} required />
                      </div>
                      <div>
                        <label htmlFor="gate-years" className={labelCls}>{tr("سنوات الخبرة", "Years of experience")}</label>
                        <input id="gate-years" type="number" min={0} max={80} dir="ltr" className={`${inputCls} text-left`} value={yearsExperience} onChange={(e) => setYearsExperience(e.target.value)} required />
                      </div>
                    </div>
                    <div>
                      <span className={labelCls}>{tr("التخصصات", "Specialties")}</span>
                      <div className="flex flex-wrap gap-2">
                        {SPECIALTIES.map((s) => {
                          const active = specialties.includes(s);
                          return (
                            <button
                              key={s}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggleIn(specialties, s, setSpecialties)}
                              className={`rounded-full border px-3 py-1.5 text-xs font-bold ${active ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-600"}`}
                            >
                              {tr(SPECIALTY_LABELS[s].ar, SPECIALTY_LABELS[s].en)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <span className={labelCls}>{tr("المدن", "Cities")}</span>
                      <div className="flex flex-wrap gap-2">
                        {CITIES.map((c) => {
                          const active = cities.includes(c);
                          return (
                            <button
                              key={c}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggleIn(cities, c, setCities)}
                              className={`rounded-full border px-3 py-1.5 text-xs font-bold ${active ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white text-ink-600"}`}
                            >
                              {tr(CITY_LABELS[c].ar, CITY_LABELS[c].en)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {tab === "register" && (
                  <p className="flex items-center justify-center gap-1.5 text-center text-sm font-bold text-brand-700">
                    <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {tr("التسجيل مجاني — لا حاجة لبطاقة ائتمان", "Registration is free — no credit card required")}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
                  {tab === "register"
                    ? tr("إنشاء الحساب وإرسال الرمز", "Create account & send code")
                    : tr("إرسال رمز الدخول", "Send login code")}
                </button>
                <p className="flex items-center justify-center gap-1.5 text-center text-xs text-ink-500">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {tr("لن تتمكن من تصفح الموقع قبل التحقق من بريدك الإلكتروني.", "You can't browse the site until your email is verified.")}
                </p>
              </form>
            </>
          ) : (
            <form onSubmit={verifyCode} className="space-y-4">
              <p className="text-sm text-ink-600">
                {tr("أرسلنا رمز تحقق إلى", "We sent a verification code to")} <strong dir="ltr">{email}</strong>
              </p>
              {devHint && (
                <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-700" dir="ltr">
                  Dev code: {devHint}
                </p>
              )}
              <div>
                <label htmlFor="gate-code" className={labelCls}>{tr("رمز التحقق", "Verification code")}</label>
                <input
                  id="gate-code"
                  dir="ltr"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className={`${inputCls} text-center text-lg tracking-[0.3em]`}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 8))}
                  placeholder="• • • • • •"
                  autoFocus
                />
              </div>
              <button
                type="submit"
                disabled={busy || code.trim().length < 6}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
                {tr("تحقق ودخول", "Verify & enter")}
              </button>
              <div className="flex items-center justify-between text-sm">
                <button type="button" className="font-bold text-brand-700 hover:underline" onClick={() => { setStep("form"); setError(""); }} disabled={busy}>
                  {tr("تغيير البريد", "Change email")}
                </button>
                <button type="button" className="font-bold text-brand-700 hover:underline" onClick={() => void requestCode()} disabled={busy}>
                  {tr("إعادة إرسال الرمز", "Resend code")}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Splash overlay — brand landing shown for ~2s, then fades out */}
      {splash !== "gone" && (
        <div
          className={`fixed inset-0 z-50 grid place-items-center bg-gradient-to-b from-brand-700 via-brand-600 to-ink-900 text-white transition-opacity duration-500 ${splash === "fade" ? "pointer-events-none opacity-0" : "opacity-100"}`}
          aria-hidden={splash === "fade"}
        >
          <div className="px-6 text-center">
            <div className="mb-3 flex items-center justify-center gap-3 motion-safe:animate-pulse">
              <Scale className="h-10 w-10" aria-hidden="true" />
              <span className="text-4xl font-black tracking-tight sm:text-5xl">WakeelyPro</span>
            </div>
            <p className="text-lg font-bold">{tr("افهم حقوقك وتعامل مع القانون بثقة", "Understand your rights and deal with the law with confidence")}</p>
            <p className="mt-1 text-sm text-white/80">{tr("منصة قانونية ذكية للمحامين والمواطنين في الإمارات", "A smart legal platform for lawyers and citizens in UAE")}</p>
            <div className="mx-auto mt-8 h-1 w-56 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label={tr("جارٍ التحميل", "Loading")}>
              <div
                className="h-full rounded-full bg-white"
                style={{ width: progress ? "100%" : "0%", transition: `width ${splashMs}ms linear` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
