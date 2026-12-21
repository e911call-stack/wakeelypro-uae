"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import { redactAnalyticsUrl } from "@/lib/analytics-url";

function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (posthog.__loaded) {
      posthog.capture("$pageview", { $current_url: redactAnalyticsUrl(window.location.href) });
    }
  }, [pathname]);

  return null;
}

export function PostHogPageView() {
  return (
    <Suspense fallback={null}>
      <PageViewTracker />
    </Suspense>
  );
}
