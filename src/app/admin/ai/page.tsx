import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {getAdminAiStats} from "@/lib/admin/ai-logs";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {Activity, Cpu, Clock, ShieldAlert, TrendingUp, Zap, FileBarChart, ArrowRight, ArrowLeft} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminAiPage() {
  await requirePermission("ai:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const stats = await getAdminAiStats();
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700">
          <Cpu className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("حوكمة الذكاء الاصطناعي", "AI Governance")}</h1>
          <p className="text-sm text-ink-500">{t("مراقبة عمليات الذكاء الاصطناعي عبر المنصة", "Monitor AI operations across the platform")}</p>
        </div>
      </div>

      {/* Top metrics */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600"><Activity className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.total.toLocaleString(isAr ? "ar" : "en")}</div>
              <div className="text-xs text-ink-500">{t("إجمالي العمليات", "Total jobs")}</div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-600"><TrendingUp className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.last24h.toLocaleString(isAr ? "ar" : "en")}</div>
              <div className="text-xs text-ink-500">{t("آخر 24 ساعة", "Last 24 hours")}</div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-100 text-blue-600"><Clock className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.avgLatencyMs !== null ? `${Math.round(stats.avgLatencyMs)}ms` : "—"}</div>
              <div className="text-xs text-ink-500">{t("متوسط زمن المعالجة", "Avg latency")}</div>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600"><Zap className="h-5 w-5" /></div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.avgConfidence !== null ? `${Math.round(stats.avgConfidence * 100)}%` : "—"}</div>
              <div className="text-xs text-ink-500">{t("متوسط الثقة", "Avg confidence")}</div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Confidence distribution + Safety flags */}
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title={t("توزيع الثقة", "Confidence Distribution")} icon={<FileBarChart className="h-5 w-5" />} />
          <CardBody className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-600">{t("عالية (>80%)", "High (>80%)")}</span>
              <Badge tone="success">{stats.highConfidence}</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-ink-600">{t("منخفضة (<50%)", "Low (<50%)")}</span>
              <Badge tone="danger">{stats.lowConfidence}</Badge>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100">
              <div className="h-full bg-gradient-to-l from-emerald-500 to-emerald-600" style={{ width: `${stats.total > 0 ? (stats.highConfidence / stats.total) * 100 : 0}%` }} />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("أعلام الأمان", "Safety Flags")} icon={<ShieldAlert className="h-5 w-5" />} />
          <CardBody>
            <div className="text-3xl font-extrabold text-rose-600">{stats.withSafetyFlags}</div>
            <p className="mt-1 text-xs text-ink-500">{t("عملية تحتوي على أعلام أمان", "jobs with safety flags")}</p>
            {stats.withSafetyFlags > 0 && (
              <Link href="/admin/ai/jobs?hasFlag=true" className="mt-3 block">
                <Button variant="outline" size="sm">{t("عرض", "View")} <ArrowIcon className="h-3 w-3" /></Button>
              </Link>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("آخر 7 أيام", "Last 7 Days")} icon={<TrendingUp className="h-5 w-5" />} />
          <CardBody>
            <div className="text-3xl font-extrabold text-brand-600">{stats.last7d}</div>
            <p className="mt-1 text-xs text-ink-500">{t("عملية هذا الأسبوع", "jobs this week")}</p>
          </CardBody>
        </Card>
      </div>

      {/* Model usage + Prompt versions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t("استخدام النماذج", "Model Usage")} icon={<Cpu className="h-5 w-5" />} />
          <CardBody>
            {stats.byModel.length === 0 ? <p className="text-sm text-ink-400">{t("لا بيانات.", "No data.")}</p> : (
              <ul className="space-y-3">
                {stats.byModel.map((m) => {
                  const pct = stats.total > 0 ? Math.round((m.count / stats.total) * 100) : 0;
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

        <Card>
          <CardHeader title={t("إصدارات الـ Prompt", "Prompt Versions")} icon={<Activity className="h-5 w-5" />} />
          <CardBody>
            {stats.promptVersions.length === 0 ? <p className="text-sm text-ink-400">{t("لا بيانات.", "No data.")}</p> : (
              <ul className="space-y-2">
                {stats.promptVersions.map((pv) => (
                  <li key={pv.promptVersion} className="flex items-center justify-between text-sm">
                    <span className="font-mono text-xs text-ink-700">{pv.promptVersion}</span>
                    <Badge tone="info">{pv.count}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Quick links */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link href="/admin/ai/jobs">
          <Card className="transition-colors hover:border-brand-300 hover:bg-brand-50/30">
            <CardBody className="flex items-center gap-3 py-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand-100 text-brand-600"><Activity className="h-5 w-5" /></div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-ink-900">{t("سجل العمليات", "Job Logs")}</div>
                <div className="text-xs text-ink-500">{t("فحص جميع عمليات الذكاء الاصطناعي", "Inspect all AI operations")}</div>
              </div>
              <ArrowIcon className="h-4 w-4 text-ink-400" />
            </CardBody>
          </Card>
        </Link>
        <Link href="/admin/ai/quality">
          <Card className="transition-colors hover:border-brand-300 hover:bg-brand-50/30">
            <CardBody className="flex items-center gap-3 py-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-100 text-amber-600"><FileBarChart className="h-5 w-5" /></div>
              <div className="flex-1">
                <div className="text-sm font-semibold text-ink-900">{t("لوحة الجودة", "Quality Dashboard")}</div>
                <div className="text-xs text-ink-500">{t("مراقبة جودة تحليلات الذكاء الاصطناعي", "Monitor AI analysis quality")}</div>
              </div>
              <ArrowIcon className="h-4 w-4 text-ink-400" />
            </CardBody>
          </Card>
        </Link>
      </div>
    </div>
  );
}
