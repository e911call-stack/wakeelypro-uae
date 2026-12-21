import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminAiStats } from "@/lib/admin/ai-logs";
import { getAdminMetrics } from "@/lib/admin/metrics";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileBarChart, TrendingUp, TrendingDown, ShieldAlert, Activity } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminAiQualityPage() {
  await requirePermission("ai:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const [aiStats, adminMetrics] = await Promise.all([
    getAdminAiStats(),
    getAdminMetrics(),
  ]);

  const totalAnalyses = adminMetrics.analysis.total;
  const pendingReview = adminMetrics.analysis.pendingReview;
  const approved = adminMetrics.analysis.approved;
  const rejected = adminMetrics.analysis.rejected;
  const flagged = adminMetrics.analysis.flagged;

  // Correction rate = rejected + flagged / total
  const correctionRate = totalAnalyses > 0 ? ((rejected + flagged) / totalAnalyses) * 100 : 0;
  // Acceptance rate = approved / total
  const acceptanceRate = totalAnalyses > 0 ? (approved / totalAnalyses) * 100 : 0;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-amber-100 text-amber-700">
          <FileBarChart className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("لوحة جودة الذكاء الاصطناعي", "AI Quality Dashboard")}</h1>
          <p className="text-sm text-ink-500">{t("مراقبة جودة تحليلات الذكاء الاصطناعي", "Monitor AI analysis quality")}</p>
        </div>
      </div>

      {/* Quality metrics */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><TrendingUp className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{acceptanceRate.toFixed(1)}%</div>
              <div className="text-xs text-ink-500">{t("معدل القبول", "Acceptance rate")}</div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-rose-100 text-rose-600"><TrendingDown className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{correctionRate.toFixed(1)}%</div>
              <div className="text-xs text-ink-500">{t("معدل التصحيح", "Correction rate")}</div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600"><ShieldAlert className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{aiStats.withSafetyFlags}</div>
              <div className="text-xs text-ink-500">{t("أعلام أمان", "Safety flags")}</div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-100 text-blue-600"><Activity className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{aiStats.avgLatencyMs !== null ? `${Math.round(aiStats.avgLatencyMs)}ms` : "—"}</div>
              <div className="text-xs text-ink-500">{t("متوسط الزمن", "Avg latency")}</div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Review breakdown */}
      <Card className="mb-6">
        <CardHeader title={t("تفصيل المراجعة", "Review Breakdown")} />
        <CardBody className="space-y-4">
          <QualityBar label={t("بانتظار المراجعة", "Pending Review")} count={pendingReview} total={totalAnalyses} color="amber" isAr={isAr} />
          <QualityBar label={t("موافَق عليها", "Approved")} count={approved} total={totalAnalyses} color="emerald" isAr={isAr} />
          <QualityBar label={t("مرفوضة", "Rejected")} count={rejected} total={totalAnalyses} color="rose" isAr={isAr} />
          <QualityBar label={t("مُعلَّمة", "Flagged")} count={flagged} total={totalAnalyses} color="amber" isAr={isAr} />
        </CardBody>
      </Card>

      {/* Confidence distribution */}
      <Card className="mb-6">
        <CardHeader title={t("توزيع الثقة", "Confidence Distribution")} icon={<FileBarChart className="h-5 w-5" />} />
        <CardBody className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-ink-600">{t("عالية (>80%)", "High (>80%)")}</span>
            <Badge tone="success">{aiStats.highConfidence} {t("عملية", "jobs")}</Badge>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full bg-emerald-500" style={{ width: `${aiStats.total > 0 ? (aiStats.highConfidence / aiStats.total) * 100 : 0}%` }} />
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-ink-600">{t("منخفضة (<50%)", "Low (<50%)")}</span>
            <Badge tone="danger">{aiStats.lowConfidence} {t("عملية", "jobs")}</Badge>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full bg-rose-500" style={{ width: `${aiStats.total > 0 ? (aiStats.lowConfidence / aiStats.total) * 100 : 0}%` }} />
          </div>
        </CardBody>
      </Card>

      {/* Model usage */}
      <Card>
        <CardHeader title={t("استخدام النماذج", "Model Usage")} />
        <CardBody>
          {aiStats.byModel.length === 0 ? (
            <p className="text-sm text-ink-400">{t("لا بيانات.", "No data.")}</p>
          ) : (
            <ul className="space-y-3">
              {aiStats.byModel.map((m) => {
                const pct = aiStats.total > 0 ? Math.round((m.count / aiStats.total) * 100) : 0;
                return (
                  <li key={m.model}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-mono text-xs text-ink-700">{m.model}</span>
                      <span className="text-ink-500">{m.count} ({pct}%)</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-ink-100">
                      <div className="h-full bg-gradient-to-l from-brand-500 to-brand-600" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function QualityBar({ label, count, total, color, isAr }: { label: string; count: number; total: number; color: string; isAr: boolean }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  const colorClasses: Record<string, string> = {
    emerald: "bg-emerald-500",
    rose: "bg-rose-500",
    amber: "bg-amber-500",
    blue: "bg-blue-500",
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="text-ink-600">{label}</span>
        <span className="text-ink-500">{count.toLocaleString(isAr ? "ar" : "en")} ({pct.toFixed(1)}%)</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-ink-100">
        <div className={`h-full ${colorClasses[color] ?? "bg-brand-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
