"use client";

import { useState } from "react";
import { useLocale } from "@/lib/locale-provider";
import { ShieldCheck } from "lucide-react";

interface LawyerEngagementDisclaimerProps {
  onAccept: () => void;
  lawyerName?: string;
}

export function LawyerEngagementDisclaimer({
  onAccept,
  lawyerName,
}: LawyerEngagementDisclaimerProps) {
  const { t, locale } = useLocale();
  const [checked, setChecked] = useState(false);

  const handleAccept = () => {
    if (!checked) return;
    onAccept();
  };

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
      <div className="flex items-start gap-3">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-700">
          <ShieldCheck className="h-4 w-4" />
        </div>
        <div className="flex-1">
          <h4 className="text-sm font-bold text-ink-900">
            {t.disclaimer.engagementTitle}
          </h4>
          <p className="mt-1 text-xs leading-6 text-ink-600">
            {lawyerName
              ? locale === "ar"
                ? `بالمتابعة، أنت تقر وتوافق على أن علاقة قانونية محتملة مع ${lawyerName} هي علاقة مباشرة بينك وبين المحامي فقط، ولا تشمل المنصة.`
                : `By proceeding, you acknowledge that any potential legal relationship with ${lawyerName} is solely between you and the lawyer, and does not involve the platform.`
              : t.disclaimer.engagementNotice}
          </p>

          <label className="mt-3 flex cursor-pointer items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-amber-300 text-brand-600 focus:ring-brand-500"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span className="text-xs leading-5 text-ink-700">
              {t.disclaimer.engagementCheckbox}
            </span>
          </label>

          <button
            type="button"
            onClick={handleAccept}
            disabled={!checked}
            className="mt-3 w-full rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {locale === "ar" ? "متابعة" : "Continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
