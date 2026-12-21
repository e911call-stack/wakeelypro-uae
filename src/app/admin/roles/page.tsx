import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { STAFF_ROLES, ROLE_PERMISSIONS, ROLE_LABELS, PERMISSION_LABELS } from "@/lib/admin/permissions";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KeyRound } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminRolesPage() {
  await requirePermission("roles:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><KeyRound className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("الأدوار والصلاحيات", "Roles & Permissions")}</h1>
          <p className="text-sm text-ink-500">{t("مصفوفة الأدوار الافتراضية والصلاحيات", "Default role-permission matrix")}</p>
        </div>
      </div>

      <div className="space-y-4">
        {STAFF_ROLES.map((role) => {
          const perms = ROLE_PERMISSIONS[role] ?? [];
          return (
            <Card key={role}>
              <CardHeader title={isAr ? ROLE_LABELS[role]?.ar : ROLE_LABELS[role]?.en ?? role} description={`${perms.length} ${t("صلاحية", "permissions")}`} />
              <CardBody>
                <div className="flex flex-wrap gap-2">
                  {perms.map((p: string) => (
                    <Badge key={p} tone={role === "SUPER_ADMIN" ? "danger" : "neutral"}>
                      {isAr ? PERMISSION_LABELS[p]?.ar : PERMISSION_LABELS[p]?.en ?? p}
                    </Badge>
                  ))}
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
