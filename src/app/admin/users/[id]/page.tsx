import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requirePermission} from "@/lib/session-server";
import {getAdminUserById} from "@/lib/admin/users";
import {AdminActionButton} from "@/components/admin/action-button";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {ArrowRight, ArrowLeft, ShieldAlert, ShieldCheck, ShieldOff, Mail, Phone, Calendar, Activity, FileText, CreditCard, Briefcase} from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("users:read");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const { id } = await params;
  const user = await getAdminUserById(id);
  if (!user) notFound();

  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <div className="container-page max-w-5xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link
        href="/admin/users"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"
      >
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للمستخدمين", "Back to Users")}
      </Link>

      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-2xl font-bold text-white shadow-lg">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{user.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-500">
              {user.email && (
                <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {user.email}</span>
              )}
              <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" /> {user.phone}</span>
              <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {user.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone={user.role === "ADMIN" ? "danger" : user.role === "LAWYER" ? "info" : "neutral"}>
                {user.role === "ADMIN" ? (isAr ? "مدير" : "Admin") : user.role === "LAWYER" ? (isAr ? "محامٍ" : "Lawyer") : (isAr ? "مواطن" : "Citizen")}
              </Badge>
              {user.isVerified && <Badge tone="success">{t("موثّق", "Verified")}</Badge>}
              {user.revokedAt && <Badge tone="danger">{t("موقوف", "Suspended")}</Badge>}
              {user.lawyerProfile && (
                <Link href={`/admin/lawyers/${user.lawyerProfile.id}`}>
                  <Badge tone="info">{t("ملف محامٍ", "Lawyer profile")} →</Badge>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {user.revokedAt ? (
            <AdminActionButton
              href={`/api/admin/users/${user.id}/reactivate`}
              label={t("إعادة التفعيل", "Reactivate")}
              variant="default"
              icon={<ShieldCheck className="h-4 w-4" />}
            />
          ) : (
            <AdminActionButton
              href={`/api/admin/users/${user.id}/suspend`}
              label={t("إيقاف المستخدم", "Suspend User")}
              variant="destructive"
              icon={<ShieldAlert className="h-4 w-4" />}
              requireReason
              reasonLabel={t("سبب الإيقاف:", "Reason for suspension:")}
            />
          )}
          <AdminActionButton
            href={`/api/admin/users/${user.id}/revoke-sessions`}
            label={t("إنهاء الجلسات", "Revoke Sessions")}
            variant="outline"
            icon={<ShieldOff className="h-4 w-4" />}
          />
        </div>
      </div>

      {/* Activity summary */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Briefcase} label={t("قضايا", "Cases")} value={user.matters.length} isAr={isAr} />
        <StatCard icon={FileText} label={t("مستندات", "Documents")} value={user.documents.length} isAr={isAr} />
        <StatCard icon={Activity} label={t("تحليلات", "Analyses")} value={user.analyses.length} isAr={isAr} />
        <StatCard icon={CreditCard} label={t("مدفوعات", "Payments")} value={user.payments.length} isAr={isAr} />
      </div>

      {/* Activity timeline */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Cases */}
        <Card>
          <CardHeader title={t("القضايا", "Cases")} icon={<Briefcase className="h-5 w-5" />} />
          <CardBody>
            {user.matters.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا قضايا.", "No cases.")}</p>
            ) : (
              <ul className="space-y-2">
                {user.matters.slice(0, 5).map((m) => (
                  <li key={m.id} className="flex items-center justify-between text-sm">
                    <Link href={`/admin/cases/${m.id}`} className="truncate font-medium text-ink-900 hover:text-brand-700">
                      {m.title}
                    </Link>
                    <Badge tone="neutral">{m.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Analyses */}
        <Card>
          <CardHeader title={t("التحليلات القانونية", "Legal Analyses")} icon={<Activity className="h-5 w-5" />} />
          <CardBody>
            {user.analyses.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا تحليلات.", "No analyses.")}</p>
            ) : (
              <ul className="space-y-2">
                {user.analyses.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-center justify-between text-sm">
                    <Link href={`/admin/legal-analysis/${a.id}`} className="truncate font-medium text-ink-900 hover:text-brand-700">
                      {a.documentTitle}
                    </Link>
                    <Badge tone={a.reviewStatus === "APPROVED" ? "success" : a.reviewStatus === "REJECTED" ? "danger" : a.reviewStatus === "FLAGGED" ? "warning" : "neutral"}>
                      {a.reviewStatus}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Documents */}
        <Card>
          <CardHeader title={t("المستندات", "Documents")} icon={<FileText className="h-5 w-5" />} />
          <CardBody>
            {user.documents.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا مستندات.", "No documents.")}</p>
            ) : (
              <ul className="space-y-2">
                {user.documents.slice(0, 5).map((d) => (
                  <li key={d.id} className="flex items-center justify-between text-sm">
                    <Link href={`/admin/documents/${d.id}`} className="truncate font-medium text-ink-900 hover:text-brand-700">
                      {d.title}
                    </Link>
                    <div className="flex items-center gap-2">
                      <Badge tone="info">{d.documentType}</Badge>
                      <Badge tone={d.status === "PROCESSED" ? "success" : d.status === "FAILED" ? "danger" : "neutral"}>{d.status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Payments */}
        <Card>
          <CardHeader title={t("المدفوعات", "Payments")} icon={<CreditCard className="h-5 w-5" />} />
          <CardBody>
            {user.payments.length === 0 ? (
              <p className="text-sm text-ink-400">{t("لا مدفوعات.", "No payments.")}</p>
            ) : (
              <ul className="space-y-2">
                {user.payments.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex items-center justify-between text-sm">
                    <span className="text-ink-700">{(p.amount / 100).toLocaleString(isAr ? "ar" : "en")} {t("درهم", "AED")}</span>
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{p.kind}</Badge>
                      <Badge tone={p.status === "PAID" ? "success" : p.status === "FAILED" ? "danger" : "neutral"}>{p.status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Audit info */}
      <Card className="mt-6">
        <CardHeader title={t("معلومات الجلسة", "Session Info")} icon={<ShieldAlert className="h-5 w-5" />} />
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-3 text-sm">
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("إصدار الجلسة", "Session Version")}</div>
              <div className="mt-1 font-bold text-ink-900">{user.sessionVersion}</div>
            </div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("إلغاء الجلسة", "Revoked At")}</div>
              <div className="mt-1 font-bold text-ink-900">
                {user.revokedAt ? user.revokedAt.toLocaleString(isAr ? "ar-AE" : "en-US") : (t("غير ملغاة", "Not revoked"))}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium uppercase tracking-wide text-ink-400">{t("آخر تحديث", "Last Updated")}</div>
              <div className="mt-1 font-bold text-ink-900">{user.updatedAt.toLocaleString(isAr ? "ar-AE" : "en-US")}</div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, isAr }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number; isAr: boolean }) {
  return (
    <Card>
      <CardBody className="flex items-center gap-3 py-4">
        <div className="grid h-10 w-10 place-items-center rounded-lg bg-ink-100 text-ink-600">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-2xl font-extrabold text-ink-900">{value.toLocaleString(isAr ? "ar" : "en")}</div>
          <div className="text-xs text-ink-500">{label}</div>
        </div>
      </CardBody>
    </Card>
  );
}
