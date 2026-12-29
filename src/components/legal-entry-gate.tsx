"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "@/lib/locale-provider";
import { getDisclaimerAccepted, setDisclaimerAccepted } from "@/lib/disclaimer";
import { ShieldCheck, Lock } from "lucide-react";

// Pages people only read get a small notice instead of the blocking pop-up.
// Sign-up and the tools still require the tick box.
const READING_PAGES = ["/library", "/guides", "/learn", "/easy-law", "/questions", "/legal"];
export function isReadingPage(pathname: string): boolean {
  if (pathname === "/questions/ask") return false;
  return pathname === "/" || READING_PAGES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function LegalEntryGate() {
  const pathname = usePathname();
  const [noticeClosed, setNoticeClosed] = useState(false);
  const { locale, t: dict } = useLocale();
  const t = (ar: string, en: string) => locale === "ar" ? ar : en;
  const [showGate, setShowGate] = useState(false);
  const [locked, setLocked] = useState(false);
  const [checked, setChecked] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      setNoticeClosed(sessionStorage.getItem("wp.readingNotice") === "closed");
    } catch {}
    if (!getDisclaimerAccepted()) {
      setShowGate(true);
    }
  }, []);

  const handleAgree = () => {
    setDisclaimerAccepted();
    setShowGate(false);
  };

  const handleDisagree = () => {
    setLocked(true);
  };

  if (!mounted || !showGate) return null;

  if (isReadingPage(pathname)) {
    if (noticeClosed) return null;
    // Closing hides the notice; it is not recorded as agreement.
    const closeNotice = () => {
      setNoticeClosed(true);
      try {
        sessionStorage.setItem("wp.readingNotice", "closed");
      } catch {}
    };
    return (
      <div role="note" className="fixed inset-x-3 bottom-20 z-[60] mx-auto flex max-w-2xl items-center gap-3 rounded-2xl border border-ink-200 bg-white p-3 shadow-xl md:bottom-4">
        <p className="flex-1 text-xs leading-6 text-ink-700">
          {t("معلومات قانونية عامة، وليست استشارة قانونية.", "General legal information, not legal advice.")}{" "}
          <Link href="/legal/disclaimer" className="font-semibold text-brand-700 underline">
            {t("إخلاء المسؤولية", "Disclaimer")}
          </Link>
        </p>
        <button type="button" onClick={closeNotice} className="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">
          {t("حسناً", "OK")}
        </button>
      </div>
    );
  }

  if (locked) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/95 p-6">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 grid h-16 w-16 place-items-center rounded-2xl bg-ink-800 text-ink-400">
            <Lock className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-extrabold text-white">
            {locale === "ar" ? "تم رفض الشروط" : "Access Denied"}
          </h2>
          <p className="mt-3 text-sm font-medium leading-7 text-ink-300">
            {dict.disclaimer.entryGateLocked}
          </p>
          <button
            type="button"
            onClick={() => setLocked(false)}
            className="mt-6 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-ink-900 hover:bg-ink-100"
          >
            {t("العودة", "Go Back")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="bg-gradient-to-r from-brand-700 to-brand-600 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/20 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-extrabold text-white">
              {dict.disclaimer.entryGateTitle}
            </h2>
          </div>
        </div>

        <div className="px-6 py-5">
          <p className="text-sm font-medium leading-7 text-ink-700">
            {dict.disclaimer.entryGateNotice}
          </p>

          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 bg-ink-50 p-4">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-500"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span className="text-sm font-medium leading-6 text-ink-700">
              {locale === "ar"
                ? "أقر بأنني قرأت وأفهمت شروط إخلاء المسؤولية وأوافق عليها."
                : "I confirm that I have read, understood, and agree to the disclaimer terms."}
            </span>
          </label>

          <div className="mt-5 flex gap-3">
            <button
              type="button"
              onClick={handleDisagree}
              className="flex-1 rounded-xl border border-ink-200 px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
            >
              {dict.disclaimer.entryGateDisagree}
            </button>
            <button
              type="button"
              onClick={handleAgree}
              disabled={!checked}
              className="flex-1 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {dict.disclaimer.entryGateAgree}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
