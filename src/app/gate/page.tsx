import { Suspense } from "react";
import type { Metadata } from "next";
import { GateClient } from "./gate-client";

export const metadata: Metadata = {
  title: "دخول المنصة",
  description: "سجّل بحساب موثّق بالبريد الإلكتروني للوصول إلى منصة WakeelyPro.",
  robots: { index: false, follow: false },
};

function GateSplashFallback() {
  return (
    <div className="grid min-h-[70vh] place-items-center bg-gradient-to-b from-brand-700 via-brand-600 to-ink-900 px-4 text-white">
      <div className="text-center">
        <div className="text-4xl font-black tracking-tight sm:text-5xl">WakeelyPro</div>
        <p className="mt-2 text-sm text-white/80">منصة قانونية ذكية للمحامين والمواطنين في الإمارات</p>
      </div>
    </div>
  );
}

export default function GatePage() {
  // GateClient reads useSearchParams() — Next requires a Suspense boundary
  // around it or prerendering /gate fails the production build.
  return (
    <Suspense fallback={<GateSplashFallback />}>
      <GateClient />
    </Suspense>
  );
}
