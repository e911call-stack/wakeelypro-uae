"use client";

import {useState} from "react";
import {useLocale} from "@/lib/locale-provider";
import {getDisclaimerAccepted, setDisclaimerAccepted, getDisclaimerTimestamp} from "@/lib/disclaimer";
import {CheckCircle} from "lucide-react";

export function DisclaimerAcceptButton() {
  const { t, locale } = useLocale();
  const [accepted, setAccepted] = useState(getDisclaimerAccepted());
  const timestamp = getDisclaimerTimestamp();

  const handleAccept = () => {
    setDisclaimerAccepted();
    setAccepted(true);
  };

  if (accepted) {
    return (
      <div className="rounded-xl border border-green-200 bg-green-50 p-4">
        <div className="flex items-center gap-3">
          <CheckCircle className="h-5 w-5 text-green-600" />
          <div>
            <p className="text-sm font-semibold text-green-800">
              {t.disclaimer.acceptanceStatus}
            </p>
            {timestamp && (
              <p className="text-xs text-green-600">
                {t.disclaimer.acceptanceDate}: {new Date(timestamp).toLocaleDateString(locale === "ar" ? "ar-AE" : "en-US")}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleAccept}
      className="mt-6 w-full rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700"
    >
      {t.disclaimer.acceptButton}
    </button>
  );
}
