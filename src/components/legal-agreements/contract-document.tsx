import type {
  AgreementFieldValues,
  AgreementSection,
} from "@/lib/legal-agreements/types";
import { applyFieldsToSections } from "@/lib/legal-agreements/render";
import { formatDubaiAr } from "@/lib/legal-agreements/dates";

/**
 * Read-only contract renderer (Arabic RTL) shared by the Super Admin
 * preview and the public signing page. Text is rendered as React text
 * (auto-escaped) — never dangerouslySetInnerHTML.
 */
export interface ContractDocumentSignerInfo {
  partyLabelAr: string;
  signerName: string;
  signerEmail: string;
  status: string;
  signedAt: Date | null;
}

export function ContractDocument({
  titleAr,
  refNo,
  fields,
  sections,
  signers,
}: {
  titleAr: string;
  refNo?: string;
  fields: AgreementFieldValues;
  sections: AgreementSection[];
  signers?: ContractDocumentSignerInfo[];
}) {
  const rendered = applyFieldsToSections(sections, fields);
  return (
    <article dir="rtl" lang="ar" className="rounded-2xl border border-ink-200 bg-white p-6 shadow-sm sm:p-10">
      <h1 className="text-center text-xl font-extrabold leading-9 text-ink-900 sm:text-2xl">
        {titleAr}
      </h1>
      {refNo && (
        <p dir="ltr" className="mt-2 text-center text-xs font-medium tracking-wide text-ink-400">
          {refNo} • WakeelyPro.com
        </p>
      )}
      <div className="my-6 border-t border-ink-200" />
      <div className="space-y-6 text-[15px] leading-8 text-ink-800">
        {rendered.map((section, si) => (
          <section key={si}>
            {section.headingAr.trim() && (
              <h2 className="mb-2 text-base font-bold text-ink-900">{section.headingAr}</h2>
            )}
            <div className="space-y-2">
              {section.paragraphsAr.map((p, pi) => (
                <p key={pi} className="text-justify">{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>

      {signers && signers.length > 0 && (
        <div className="mt-10 border-t-2 border-ink-200 pt-6">
          <h2 className="mb-4 text-base font-bold text-ink-900">التوقيع</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {signers.map((s) => (
              <div key={s.signerEmail} className="rounded-xl border border-ink-200 p-4">
                <p className="font-bold text-ink-900">{s.partyLabelAr}</p>
                <p className="mt-1 text-sm text-ink-700">{s.signerName}</p>
                <p dir="ltr" className="text-left text-xs text-ink-400">{s.signerEmail}</p>
                <div className="mt-4 flex h-16 items-end border-b border-dashed border-ink-300 pb-1">
                  {s.status === "SIGNED" && s.signedAt ? (
                    <span className="text-sm text-emerald-700">
                      ✓ موقّعة إلكترونياً — {formatDubaiAr(s.signedAt)} (بتوقيت دبي)
                    </span>
                  ) : (
                    <span className="text-sm italic text-ink-400">…………………</span>
                  )}
                </div>
                <p className="mt-2 text-xs text-ink-500">
                  التاريخ:{" "}
                  {s.signedAt ? formatDubaiAr(s.signedAt) : "…………………"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
