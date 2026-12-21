"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Tabbed sections for the matter detail page.
 *
 * Pure client component — receives all tab content as children (rendered
 * server-side by the parent page) and toggles visibility. No data fetching.
 *
 * Tabs: Overview, Analysis, Documents, Questions, Timeline
 */

type TabKey = "overview" | "analysis" | "documents" | "questions" | "timeline";

const TABS: Array<{ key: TabKey; ar: string; en: string }> = [
  { key: "overview", ar: "نظرة عامة", en: "Overview" },
  { key: "analysis", ar: "التحليل", en: "Analysis" },
  { key: "documents", ar: "المستندات", en: "Documents" },
  { key: "questions", ar: "الأسئلة", en: "Questions" },
  { key: "timeline", ar: "السجل الزمني", en: "Timeline" },
];

export function MatterTabs({
  children,
  isAr,
  hasAnalysis,
  hasQuestions,
  initialTab = "overview",
}: {
  children: Record<TabKey, React.ReactNode>;
  isAr: boolean;
  hasAnalysis: boolean;
  hasQuestions: boolean;
  initialTab?: TabKey;
}) {
  const [active, setActive] = useState<TabKey>(initialTab);

  // Hide tabs with no content
  const visibleTabs = TABS.filter((t) => {
    if (t.key === "analysis" && !hasAnalysis) return false;
    if (t.key === "questions" && !hasQuestions) return false;
    return true;
  });

  return (
    <div>
      {/* Tab bar — horizontal scroll on mobile */}
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-ink-200 pb-px">
        {visibleTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActive(tab.key)}
            className={cn(
              "shrink-0 rounded-t-lg px-4 py-2 text-sm font-semibold transition-colors",
              active === tab.key
                ? "border-b-2 border-brand-500 text-brand-700"
                : "text-ink-500 hover:text-ink-700",
            )}
          >
            {isAr ? tab.ar : tab.en}
          </button>
        ))}
      </div>

      {/* Active tab content */}
      <div>{children[active]}</div>
    </div>
  );
}
