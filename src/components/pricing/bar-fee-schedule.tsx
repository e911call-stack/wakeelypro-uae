import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { BAR_FEE_EFFECTIVE, BAR_FEE_GROUPS, BAR_FEE_NOTES, BAR_FEE_SOURCES } from "@/lib/bar-fee-schedule";

/** UAE attorney-fee guidance tables (fees agreed in writing; no statutory minimum). */
export function BarFeeSchedule({ locale }: { locale: string }) {
  const ar = locale === "ar";
  const t = (a: string, e: string) => (ar ? a : e);
  return (
    <section className="mt-16" aria-labelledby="bar-fee-heading">
      <h2 id="bar-fee-heading" className="text-center text-2xl font-extrabold text-ink-900">
        {t("كيف تُتفق أتعاب المحاماة في الإمارات", "How attorney fees are agreed in the UAE")}
      </h2>
      <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-ink-600">
        {t(
          `المحامون المسجلون في المنصة لا يتقاضون أقل من هذه الحدود. يسري الجدول اعتباراً من ${BAR_FEE_EFFECTIVE.ar}.`,
          `Lawyers on WakeelyPro may not charge less than these minimums. The schedule takes effect on ${BAR_FEE_EFFECTIVE.en}.`,
        )}
      </p>
      <div className="mx-auto mt-8 grid max-w-4xl gap-6">
        {BAR_FEE_GROUPS.map((g) => (
          <Card key={g.titleEn}>
            <CardHeader title={t(g.titleAr, g.titleEn)} />
            <CardBody>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead>
                    <tr className="border-b border-ink-200 text-ink-500">
                      <th className="py-2 text-start font-semibold">{t("البند", "Item")}</th>
                      <th className="py-2 text-start font-semibold">{t("الحد الأدنى للأتعاب", "Minimum fee")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r) => (
                      <tr key={r.en} className="border-b border-ink-100 align-top">
                        <td className="py-2 pe-4 text-ink-800">{t(r.ar, r.en)}</td>
                        <td className="py-2 font-semibold text-ink-900">{t(r.feeAr, r.feeEn)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
      <Alert variant="info" className="mx-auto mt-6 max-w-4xl">
        <ul className="space-y-1 text-xs">
          {(ar ? BAR_FEE_NOTES.ar : BAR_FEE_NOTES.en).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs">
          {t("المصادر: ", "Sources: ")}
          {BAR_FEE_SOURCES.map((s, i) => (
            <span key={s.url}>
              {i > 0 && " · "}
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                {s.title}
              </a>
            </span>
          ))}
        </p>
      </Alert>
    </section>
  );
}
