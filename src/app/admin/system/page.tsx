import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {isStorageConfigured} from "@/lib/storage";
import {isGeminiConfigured} from "@/lib/ai-gemini";
import {getRateLimiterBackend} from "@/lib/rate-limit";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Activity, Database, Cpu, Mail, Zap, Server, Clock} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

type CheckStatus = "ok" | "degraded" | "down";

function StatusBadge({ status, isAr }: { status: CheckStatus; isAr: boolean }) {
  const tone = status === "ok" ? "success" : status === "degraded" ? "warning" : "danger";
  const label = status === "ok" ? (isAr ? "يعمل" : "OK") : status === "degraded" ? (isAr ? "مضطرب" : "Degraded") : (isAr ? "خارج الخدمة" : "Down");
  return <Badge tone={tone}>{label}</Badge>;
}

export default async function AdminSystemPage() {
  await requirePermission("security:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  // Run health checks
  const checks: { name: string; status: CheckStatus; latencyMs?: number; detail?: string; icon: any }[] = [];

  // Database
  try {
    const start = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    checks.push({ name: t("قاعدة البيانات (Neon)", "Database (Neon)"), status: "ok", latencyMs: Date.now() - start, icon: Database });
  } catch (e: any) {
    checks.push({ name: t("قاعدة البيانات (Neon)", "Database (Neon)"), status: "down", detail: e.message?.slice(0, 200), icon: Database });
  }

  // Blob storage
  checks.push({ name: t("التخزين (Vercel Blob)", "Blob Storage (Vercel)"), status: isStorageConfigured() ? "ok" : "degraded", detail: isStorageConfigured() ? undefined : "BLOB_READ_WRITE_TOKEN not set", icon: Server });

  // Gemini
  checks.push({ name: t("الذكاء الاصطناعي (Gemini)", "AI (Gemini)"), status: isGeminiConfigured() ? "ok" : "degraded", detail: isGeminiConfigured() ? undefined : "GEMINI_API_KEY not set", icon: Cpu });

  // JWT secret
  const jwtOk = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32;
  checks.push({ name: t("مفتاح JWT", "JWT Secret"), status: jwtOk ? "ok" : "down", detail: jwtOk ? undefined : "Missing or too short", icon: Zap });

  // Rate limiter (Upstash) — F2: single source of truth; spell out the
  // consequence so a MISSING backend can never be mistaken for cosmetic.
  const rlBackend = getRateLimiterBackend();
  checks.push({
    name: t("محدّد المعدل (Upstash)", "Rate Limiter (Upstash)"),
    status: rlBackend === "upstash" ? "ok" : rlBackend === "in_memory" ? "degraded" : "down",
    detail:
      rlBackend === "upstash" ? undefined
      : rlBackend === "in_memory" ? "in_memory_only_dev"
      : t("لم يتم ضبط Upstash — كل نقاط النهاية المحدودة بالمعدل سترفض الطلبات (429)", "Upstash missing — every rate-limited endpoint will refuse requests (429)"),
    icon: Activity,
  });

  // Email (Resend/SMTP)
  const emailOk = Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST);
  checks.push({ name: t("البريد (Resend/SMTP)", "Email (Resend/SMTP)"), status: emailOk ? "ok" : "degraded", detail: emailOk ? undefined : "No email provider configured", icon: Mail });

  // Overall
  const hasDown = checks.some((c) => c.status === "down");
  const hasDegraded = checks.some((c) => c.status === "degraded");
  const overall = hasDown ? "down" : hasDegraded ? "degraded" : "ok";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><Activity className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("صحة النظام", "System Health")}</h1>
          <p className="text-sm text-ink-500">{t("حالة جميع خدمات المنصة", "Health of all platform services")}</p>
        </div>
      </div>

      {/* Overall status */}
      <Card className={`mb-6 ${overall === "ok" ? "border-emerald-200 bg-emerald-50/40" : overall === "degraded" ? "border-amber-200 bg-amber-50/40" : "border-rose-200 bg-rose-50/40"}`}>
        <CardBody className="flex items-center gap-4 py-6">
          <div className={`grid h-14 w-14 place-items-center rounded-2xl ${overall === "ok" ? "bg-emerald-100 text-emerald-600" : overall === "degraded" ? "bg-amber-100 text-amber-600" : "bg-rose-100 text-rose-600"}`}>
            {overall === "ok" ? <Activity className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
          </div>
          <div>
            <div className="text-lg font-bold text-ink-900">
              {overall === "ok" ? t("النظام يعمل بشكل طبيعي", "All systems operational") : overall === "degraded" ? t("بعض الخدمات مضطربة", "Some services degraded") : t("النظام خارج الخدمة", "System is down")}
            </div>
            <div className="mt-1"><StatusBadge status={overall} isAr={isAr} /></div>
          </div>
        </CardBody>
      </Card>

      {/* Service checks */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {checks.map((check) => {
          const Icon = check.icon;
          return (
            <Card key={check.name}>
              <CardBody className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><Icon className="h-4 w-4 text-ink-400" /><span className="text-sm font-semibold text-ink-900">{check.name}</span></div>
                  <StatusBadge status={check.status} isAr={isAr} />
                </div>
                {check.latencyMs !== undefined && <div className="mt-2 text-xs text-ink-500">{check.latencyMs}ms {t("زمن الاستجابة", "latency")}</div>}
                {check.detail && <div className="mt-2 text-xs text-rose-500">{check.detail}</div>}
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* App info */}
      <Card className="mt-6">
        <CardHeader title={t("معلومات التطبيق", "Application Info")} icon={<Server className="h-5 w-5" />} />
        <CardBody>
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <div><span className="text-xs text-ink-400">{t("البيئة", "Environment")}</span><div className="font-semibold text-ink-900">{process.env.NODE_ENV ?? "?"}</div></div>
            <div><span className="text-xs text-ink-400">{t("منطقة Vercel", "Vercel Region")}</span><div className="font-semibold text-ink-900">{process.env.VERCEL_REGION ?? (isAr ? "غير معروفة" : "Unknown")}</div></div>
            <div><span className="text-xs text-ink-400">{t("رابط النشر", "Deploy URL")}</span><div className="truncate font-mono text-xs font-semibold text-ink-900">{process.env.VERCEL_URL ?? "wakeelypro-new.vercel.app"}</div></div>
          </div>
        </CardBody>
      </Card>

      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50/40 p-4">
        <p className="text-xs text-amber-700">{t("⚠ لا تعرض هذه الصفحة أي متغيرات بيئية أو أسرار. تظهر فقط حالة الخدمة.", "⚠ This page never exposes environment variables or secrets. Only service status is shown.")}</p>
      </div>
    </div>
  );
}
