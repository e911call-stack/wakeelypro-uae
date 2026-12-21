import Link from "next/link";
import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {requirePermission} from "@/lib/session-server";
import {getAdminStaffById} from "@/lib/admin/staff";
import {PERMISSIONS, PERMISSION_LABELS, ROLE_PERMISSIONS} from "@/lib/admin/permissions";
import {Card, CardBody, CardHeader} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {Button} from "@/components/ui/button";
import {ArrowRight, ArrowLeft, UserCog, ShieldCheck, ShieldOff} from "lucide-react";
import {StaffRoleForm} from "./role-form";
import {StaffPermissionForm} from "./permission-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminStaffDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("staff:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;
  const staff = await getAdminStaffById(id);
  if (!staff) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  // Get the user's effective permissions
  const effectiveRole = staff.staffRole ?? "ADMIN";
  const rolePerms = new Set(ROLE_PERMISSIONS[effectiveRole] ?? []);
  const overrides = new Map(
    (staff.staffPermissions ?? []).map((op: any) => [op.permission, op.granted])
  );

  return (
    <div className="container-page max-w-4xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/staff" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للموظفين", "Back to Staff")}
      </Link>

      <div className="mb-8 flex items-start gap-4">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-500 text-white shadow-lg">
          <UserCog className="h-8 w-8" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{staff.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge tone={staff.staffRole === "SUPER_ADMIN" ? "danger" : "info"}>{staff.staffRole ?? "ADMIN"}</Badge>
            {staff.revokedAt ? <Badge tone="danger" icon={<ShieldOff className="h-3 w-3" />}>{t("موقوف", "Suspended")}</Badge> : <Badge tone="success" icon={<ShieldCheck className="h-3 w-3" />}>{t("نشط", "Active")}</Badge>}
          </div>
          <p className="mt-1 text-xs text-ink-400">{staff.email} · {t("انضم", "Joined")} {staff.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</p>
        </div>
      </div>

      {/* Role assignment */}
      <Card className="mb-6">
        <CardHeader title={t("الدور الوظيفي", "Staff Role")} />
        <CardBody>
          <StaffRoleForm userId={staff.id} currentRole={staff.staffRole} isAr={isAr} />
        </CardBody>
      </Card>

      {/* Permissions matrix */}
      <Card className="mb-6">
        <CardHeader title={t("مصفوفة الصلاحيات", "Permission Matrix")} description={t("الصلاحيات الفعلية لهذا الموظف", "This staff member's effective permissions")} />
        <CardBody>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(PERMISSIONS).map(([_key, perm]) => {
              const inRole = rolePerms.has(perm);
              const override = overrides.get(perm);
              const effective = override !== undefined ? override : inRole;
              const overridden = override !== undefined;
              return (
                <div key={perm} className="flex items-center justify-between rounded-lg border border-ink-200 px-3 py-2 text-sm">
                  <span className="text-ink-700">{isAr ? PERMISSION_LABELS[perm]?.ar : PERMISSION_LABELS[perm]?.en ?? perm}</span>
                  <div className="flex items-center gap-2">
                    {overridden && <Badge tone={override ? "success" : "danger"}>{t("تجاوز", "Override")}</Badge>}
                    <Badge tone={effective ? "success" : "neutral"}>{effective ? t("✓ مصرّح", "✓ Granted") : t("✗ مرفوض", "✗ Denied")}</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>

      {/* Permission overrides form */}
      <Card className="mb-6">
        <CardHeader title={t("تجاوزات الصلاحيات الفردية", "Individual Permission Overrides")} description={t("أضف أو أزل صلاحيات محددة لهذا الموظف", "Add or remove specific permissions for this staff member")} />
        <CardBody>
          <StaffPermissionForm userId={staff.id} currentOverrides={staff.staffPermissions ?? []} isAr={isAr} />
        </CardBody>
      </Card>

      {/* Deactivate */}
      {!staff.revokedAt && staff.staffRole !== "SUPER_ADMIN" && (
        <Card className="border-rose-200">
          <CardHeader title={t("إلغاء التفعيل", "Deactivate")} icon={<ShieldOff className="h-5 w-5 text-rose-600" />} />
          <CardBody>
            <p className="mb-3 text-sm text-ink-600">{t("إلغاء تفعيل هذا الموظف سيوقف وصوله فوراً. يمكن إعادة التفعيل لاحقاً.", "Deactivating this staff member will immediately revoke their access. They can be reactivated later.")}</p>
            <Button variant="destructive" icon={<ShieldOff className="h-4 w-4" />}>{t("إلغاء التفعيل", "Deactivate")}</Button>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
