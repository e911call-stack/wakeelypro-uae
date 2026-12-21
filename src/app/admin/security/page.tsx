import Link from "next/link";
import {cookies} from "next/headers";
import {requirePermission} from "@/lib/session-server";
import {getSecurityEvents, getSecurityStats} from "@/lib/admin/audit-security";
import {prisma} from "@/lib/db";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {TwoFactorCard} from "@/components/admin/two-factor-card";
import {ShieldAlert, AlertTriangle, UserX, KeyRound} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminSecurityPage() {
  const { session } = await requirePermission("security:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const [events, stats, me] = await Promise.all([
    getSecurityEvents(),
    getSecurityStats(),
    prisma.user.findUnique({
      where: { id: session.id },
      select: { twoFactorEnabled: true },
    }),
  ]);
  const twoFactorEnabled = me?.twoFactorEnabled ?? false;

  const severityTone = (action: string) => {
    if (action.includes("suspend") || action.includes("quarantine") || action.includes("reject")) return "danger" as const;
    if (action.includes("role") || action.includes("permission") || action.includes("promote")) return "warning" as const;
    return "info" as const;
  };

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><ShieldAlert className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("مركز الأمان", "Security Center")}</h1>
          <p className="text-sm text-ink-500">{t("مراقبة الأحداث الأمنية", "Monitor security events")}</p>
        </div>
      </div>

      {/* Stats summary */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={stats.securityEvents24h > 0 ? "border-amber-200 bg-amber-50/30" : ""}>
          <CardBody className="flex items-center gap-3 py-4">
            <div className={`grid h-10 w-10 place-items-center rounded-lg ${stats.securityEvents24h > 0 ? "bg-amber-100 text-amber-600" : "bg-ink-100 text-ink-500"}`}>
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.securityEvents24h.toLocaleString(isAr ? "ar" : "en")}</div>
              <div className="text-xs text-ink-500">{t("أحداث 24 ساعة", "Events (24h)")}</div>
              <div className="text-[10px] text-ink-400">{t(`${stats.securityEvents7d} في 7 أيام`, `${stats.securityEvents7d} in 7 days`)}</div>
            </div>
          </CardBody>
        </Card>

        <Card className={stats.failedLogins24h > 5 ? "border-rose-200 bg-rose-50/30" : ""}>
          <CardBody className="flex items-center gap-3 py-4">
            <div className={`grid h-10 w-10 place-items-center rounded-lg ${stats.failedLogins24h > 5 ? "bg-rose-100 text-rose-600" : "bg-ink-100 text-ink-500"}`}>
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.failedLogins24h.toLocaleString(isAr ? "ar" : "en")}</div>
              <div className="text-xs text-ink-500">{t("محاولات فاشلة 24س", "Failed (24h)")}</div>
              <div className="text-[10px] text-ink-400">{t(`${stats.failedLogins7d} في 7 أيام`, `${stats.failedLogins7d} in 7 days`)}</div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-rose-100 text-rose-600">
              <UserX className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.suspendedUsers.toLocaleString(isAr ? "ar" : "en")}</div>
              <div className="text-xs text-ink-500">{t("مستخدمون موقوفون", "Suspended users")}</div>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center gap-3 py-4">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-100 text-blue-600">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <div className="text-2xl font-extrabold text-ink-900">{stats.roleChanges7d.toLocaleString(isAr ? "ar" : "en")}</div>
              <div className="text-xs text-ink-500">{t("تغييرات أدوار (7أ)", "Role changes (7d)")}</div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* 2FA management (opt-in, per admin) */}
      <TwoFactorCard enabled={twoFactorEnabled} isAr={isAr} />

      {/* Security actions */}
      <Card className="mb-6">
        <CardHeader
          title={t("الإجراءات الأمنية", "Security Actions")}
          description={t(`${events.securityActions.length} حدث`, `${events.securityActions.length} events`)}
          icon={<ShieldAlert className="h-5 w-5" />}
        />
        <CardBody className="p-0">
          {events.securityActions.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-400">{t("لا أحداث أمنية بعد.", "No security events yet.")}</p>
          ) : (
            <div className="divide-y divide-ink-100">
              {events.securityActions.map((e: any) => (
                <div key={e.id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Badge tone={severityTone(e.action)}>{e.action}</Badge>
                    <div>
                      <span className="text-sm font-medium text-ink-900">{e.actorName}</span>
                      <span className="ms-2 text-xs text-ink-400">{e.entity} · {e.entityId.slice(0, 12)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {e.ipAddress && <span className="font-mono text-xs text-ink-400">{e.ipAddress}</span>}
                    <span className="text-xs text-ink-400">{e.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
                    <Link href={`/admin/audit/${e.id}`}>
                      <button className="text-xs font-semibold text-brand-700 hover:underline">{t("تفاصيل", "Details")}</button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Failed logins */}
      <Card>
        <CardHeader
          title={t("محاولات فاشلة", "Failed Attempts")}
          description={t(`${events.failedLogins.length} حدث`, `${events.failedLogins.length} events`)}
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <CardBody className="p-0">
          {events.failedLogins.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-400">{t("لا محاولات فاشلة.", "No failed attempts.")}</p>
          ) : (
            <div className="divide-y divide-ink-100">
              {events.failedLogins.map((e: any) => (
                <div key={e.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <span className="text-sm font-medium text-ink-900">{e.action}</span>
                    <span className="ms-2 text-xs text-ink-400">{e.actorName}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {e.ipAddress && <span className="font-mono text-xs text-ink-400">{e.ipAddress}</span>}
                    <span className="text-xs text-ink-400">{e.createdAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50/40 p-4">
        <p className="text-xs text-amber-700">
          {t(
            "⚠ لا تعرض هذه الصفحة كلمات مرور أو رموز أو أسرار بيئية.",
            "⚠ This page never exposes passwords, tokens, or environment secrets.",
          )}
        </p>
      </div>
    </div>
  );
}
