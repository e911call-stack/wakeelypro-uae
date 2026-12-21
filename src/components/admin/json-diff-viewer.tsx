"use client";

import { useMemo } from "react";

/**
 * Visual JSON diff viewer.
 *
 * Renders before/after JSON side-by-side with color-coded changes:
 *   - Green: field added in "after" (not present in "before")
 *   - Red strikethrough: field removed in "after" (present in "before")
 *   - Amber: field changed value
 *   - Gray: field unchanged
 *
 * Used by the audit detail page to show exactly what an admin mutation
 * changed — far more readable than two raw <pre> blocks.
 */

interface DiffEntry {
  key: string;
  beforeValue: unknown;
  afterValue: unknown;
  status: "added" | "removed" | "changed" | "unchanged";
}

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (isObject(a) && isObject(b)) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((k) => deepEqual(a[k], b[k]));
  }
  return false;
}

function diffObjects(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): DiffEntry[] {
  const beforeObj = before ?? {};
  const afterObj = after ?? {};
  const allKeys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]);
  const entries: DiffEntry[] = [];

  for (const key of allKeys) {
    const inBefore = key in beforeObj;
    const inAfter = key in afterObj;
    const b = beforeObj[key];
    const a = afterObj[key];

    if (inBefore && !inAfter) {
      entries.push({ key, beforeValue: b, afterValue: undefined, status: "removed" });
    } else if (!inBefore && inAfter) {
      entries.push({ key, beforeValue: undefined, afterValue: a, status: "added" });
    } else if (!deepEqual(b, a)) {
      entries.push({ key, beforeValue: b, afterValue: a, status: "changed" });
    } else {
      entries.push({ key, beforeValue: b, afterValue: a, status: "unchanged" });
    }
  }

  // Sort: changed first, then added, then removed, then unchanged.
  const order: Record<DiffEntry["status"], number> = {
    changed: 0, added: 1, removed: 2, unchanged: 3,
  };
  return entries.sort((a, b) => order[a.status] - order[b.status]);
}

function formatValue(v: unknown): string {
  if (v === undefined) return "—";
  if (v === null) return "null";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v, null, 2);
}

export function JsonDiffViewer({
  before,
  after,
  isAr,
}: {
  before: unknown;
  after: unknown;
  isAr: boolean;
}) {
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const entries = useMemo(() => {
    const b = isObject(before) ? before : null;
    const a = isObject(after) ? after : null;
    if (!b && !a) return null;
    return diffObjects(b, a);
  }, [before, after]);

  if (!entries) {
    // Before/after aren't objects — fall back to raw display.
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase text-ink-500">{t("قبل", "Before")}</h4>
          <pre className="overflow-x-auto rounded-lg bg-rose-50 p-3 text-xs leading-6 text-rose-900">
            {formatValue(before)}
          </pre>
        </div>
        <div>
          <h4 className="mb-1 text-xs font-semibold uppercase text-ink-500">{t("بعد", "After")}</h4>
          <pre className="overflow-x-auto rounded-lg bg-emerald-50 p-3 text-xs leading-6 text-emerald-900">
            {formatValue(after)}
          </pre>
        </div>
      </div>
    );
  }

  const changedCount = entries.filter((e) => e.status !== "unchanged").length;

  return (
    <div>
      {/* Summary */}
      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
        <span className="font-semibold text-ink-700">
          {t(`${changedCount} حقل تغيّر`, `${changedCount} field${changedCount === 1 ? "" : "s"} changed`)}
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
          {t("مضاف", "Added")}
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
          {t("محذوف", "Removed")}
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
          {t("معدّل", "Changed")}
        </span>
      </div>

      {/* Diff table */}
      <div className="overflow-x-auto rounded-lg border border-ink-200">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
              <th className="px-3 py-2 text-start">{t("الحقل", "Field")}</th>
              <th className="px-3 py-2 text-start">{t("قبل", "Before")}</th>
              <th className="px-3 py-2 text-start">{t("بعد", "After")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {entries.map((e) => (
              <tr
                key={e.key}
                className={
                  e.status === "added" ? "bg-emerald-50/50"
                  : e.status === "removed" ? "bg-rose-50/50"
                  : e.status === "changed" ? "bg-amber-50/50"
                  : ""
                }
              >
                <td className="px-3 py-2 font-mono text-xs font-semibold text-ink-900">
                  {e.key}
                </td>
                <td className="px-3 py-2 font-mono text-xs text-ink-600">
                  {e.status === "added" ? (
                    <span className="text-ink-300">—</span>
                  ) : (
                    <span className={e.status === "removed" ? "text-rose-700 line-through" : ""}>
                      {formatValue(e.beforeValue)}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 font-mono text-xs text-ink-600">
                  {e.status === "removed" ? (
                    <span className="text-ink-300">—</span>
                  ) : (
                    <span className={e.status === "added" ? "font-bold text-emerald-700" : e.status === "changed" ? "font-bold text-amber-700" : ""}>
                      {formatValue(e.afterValue)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
