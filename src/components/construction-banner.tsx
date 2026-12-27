"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { useLocale } from "@/lib/locale-provider";

/**
 * Site-wide red notice: the platform is not live yet.
 * Hidden by default (the platform is live). Set NEXT_PUBLIC_UNDER_CONSTRUCTION=true
 * (Vercel env var, then redeploy) to show it again during a launch/maintenance window.
 */
export function ConstructionBanner() {
  const { locale } = useLocale();
  if (process.env.NEXT_PUBLIC_UNDER_CONSTRUCTION !== "true") return null;
  const ar = locale === "ar";

  return (
    <div role="status" className="bg-red-600 px-4 py-2.5 text-white">
      <div className="container-page flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center text-sm font-semibold">
        <span className="inline-flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {ar
            ? "المنصة قيد الإنشاء وغير مفعّلة بعد."
            : "This platform is under construction and not active yet."}
        </span>
        <Link
          href="/auth/register"
          className="rounded-md bg-white px-3 py-1 text-xs font-bold text-red-700 transition-colors hover:bg-red-50"
        >
          {ar ? "انضم ليصلك إشعار عند الإطلاق" : "Join to be notified when we are online"}
        </Link>
      </div>
    </div>
  );
}
