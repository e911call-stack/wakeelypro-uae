import {Alert} from "@/components/ui/alert";
import {Quote, ClipboardList, FileText} from "lucide-react";
import type {GuideBlock} from "@/lib/guides-data";
import {cn} from "@/lib/utils";

function toneStyles(tone: "info" | "warning" | "tip" | "danger") {
  switch (tone) {
    case "info":
      return { variant: "info" as const };
    case "warning":
      return { variant: "warning" as const };
    case "tip":
      return { variant: "success" as const };
    case "danger":
      return { variant: "danger" as const };
  }
}

export function GuideContent({ blocks }: { blocks: GuideBlock[] }) {
  return (
    <div className="prose-rtl max-w-none space-y-5 text-base leading-8 text-ink-800">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "h2":
            return (
              <h2
                key={i}
                className="mt-8 border-b border-ink-200 pb-2 text-xl font-extrabold text-ink-900 first:mt-0"
              >
                {b.text}
              </h2>
            );
          case "h3":
            return (
              <h3 key={i} className="mt-6 text-lg font-bold text-ink-900">
                {b.text}
              </h3>
            );
          case "p":
            return (
              <p key={i} className="text-ink-800">
                {b.text}
              </p>
            );
          case "ul":
            return (
              <ul key={i} className="list-disc space-y-2 ps-6 text-ink-800 marker:text-brand-500">
                {b.items.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={i} className="list-decimal space-y-2 ps-6 text-ink-800 marker:font-bold marker:text-brand-600">
                {b.items.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ol>
            );
          case "callout": {
            const { variant } = toneStyles(b.tone);
            return (
              <div key={i} className="my-6">
                <Alert variant={variant} title={b.title}>
                  {b.text}
                </Alert>
              </div>
            );
          }
          case "quote":
            return (
              <blockquote
                key={i}
                className="my-6 border-s-4 border-brand-300 bg-brand-50/50 px-4 py-3 italic text-ink-700"
              >
                <Quote className="mb-1 h-4 w-4 text-brand-500" />
                <div>{b.text}</div>
                {b.source && (
                  <div className="mt-1 text-xs not-italic text-ink-500">— {b.source}</div>
                )}
              </blockquote>
            );
          case "checklist":
            return (
              <div key={i} className="my-4 rounded-2xl border border-brand-200 bg-brand-50/30 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-bold text-brand-700">
                  <ClipboardList className="h-4 w-4" />
                  قائمة مراجعة
                </div>
                <ul className="space-y-2">
                  {b.items.map((item, j) => (
                    <li key={j} className="flex items-start gap-2 text-sm text-ink-800">
                      <span className="mt-1.5 grid h-4 w-4 shrink-0 place-items-center rounded border-2 border-brand-300 bg-white" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          case "table":
            return (
              <div key={i} className="my-4 overflow-x-auto rounded-2xl border border-ink-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink-200 bg-ink-50">
                      {b.headers.map((h, j) => (
                        <th key={j} className="px-4 py-2.5 text-start font-bold text-ink-900">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, j) => (
                      <tr key={j} className="border-b border-ink-100 last:border-0">
                        {row.map((cell, k) => (
                          <td key={k} className="px-4 py-2.5 text-ink-700">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "template":
            return (
              <div key={i} className="my-4 rounded-2xl border border-dashed border-violet-300 bg-violet-50/40 p-4">
                <div className="mb-2 flex items-center gap-2 text-sm font-bold text-violet-700">
                  <FileText className="h-4 w-4" />
                  نموذج جاهز
                </div>
                <div className="whitespace-pre-line text-sm leading-7 text-ink-700">
                  {b.text}
                </div>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

// Severity badge component
export function SeverityBadge({ severity }: { severity: "high" | "medium" | "low" }) {
  const config = {
    high: { label: "عاجل", className: "bg-rose-100 text-rose-700 border-rose-200" },
    medium: { label: "متوسط", className: "bg-amber-100 text-amber-700 border-amber-200" },
    low: { label: "عادي", className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  };
  const c = config[severity];
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold", c.className)}>
      {c.label}
    </span>
  );
}
