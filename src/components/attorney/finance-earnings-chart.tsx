"use client";

import {useMemo} from "react";

type MonthlyPoint = {
  month: string;
  label: string;
  grossFils: number;
  refundedFils: number;
  netFils: number;
  count: number;
};

/**
 * Lightweight CSS bar chart of monthly earnings. No chart library — pure
 * divs + CSS height. Shows the last 6 months of net earnings (after refunds).
 *
 * If all months have zero earnings, renders an honest empty state instead of
 * a misleading flat line.
 */
export function AttorneyEarningsChart({
  data,
  isAr,
}: {
  data: MonthlyPoint[];
  isAr: boolean;
}) {
  const t = (ar: string, en: string) => (isAr ? ar : en);

  // Reverse so the most recent month is on the right.
  const points = useMemo(() => [...data].reverse(), [data]);

  const maxFils = Math.max(1, ...points.map((p) => p.netFils));
  const allZero = points.every((p) => p.netFils === 0);

  if (allZero) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-ink-400">
        <div className="text-3xl font-bold">0 AED</div>
        <p className="mt-2 text-xs">
          {t(
            "لا أرباح بعد — أكمل أول استشارة مدفوعة لك لترى الرسم البياني.",
            "No earnings yet — complete your first paid consultation to see the chart.",
          )}
        </p>
      </div>
    );
  }

  return (
    <div>
      {/* Bars */}
      <div className="flex h-40 items-end justify-between gap-3" dir="ltr">
        {points.map((p, _i) => {
          const heightPct = Math.max(2, (p.netFils / maxFils) * 100);
          const hadRefund = p.refundedFils > 0;
          return (
            <div key={p.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="text-[10px] font-semibold text-ink-600">
                {p.netFils > 0 ? `${(p.netFils / 100).toFixed(p.netFils % 100 === 0 ? 0 : 1)}` : "—"}
              </div>
              <div className="relative flex h-32 w-full items-end overflow-hidden rounded-t-lg bg-ink-100">
                <div
                  className={`w-full rounded-t-lg transition-all duration-500 ${
                    hadRefund
                      ? "bg-gradient-to-t from-rose-400 to-rose-500"
                      : "bg-gradient-to-t from-emerald-500 to-emerald-400"
                  }`}
                  style={{ height: `${heightPct}%` }}
                  title={`${p.label}: ${(p.netFils / 100).toFixed(1)} AED${hadRefund ? ` (incl. ${p.refundedFils / 100} AED refund)` : ""}`}
                />
              </div>
              <div className="text-[10px] font-medium text-ink-500">{p.label}</div>
              {p.count > 0 && (
                <div className="text-[9px] text-ink-400">
                  {p.count} {t("دفعة", "pmt")}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center justify-center gap-4 text-xs text-ink-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
          {t("أرباح صافية", "Net earnings")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
          {t("شهد استرداداً", "Had refunds")}
        </span>
      </div>
    </div>
  );
}
