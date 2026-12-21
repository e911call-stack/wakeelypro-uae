import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { getAdminStaff } from "@/lib/admin/staff";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserCog, Plus, ArrowRight, ArrowLeft, ShieldCheck, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminStaffPage() {
  await requirePermission("staff:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const staff = await getAdminStaff();
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  const roleTone = (r: string | null) => r === "SUPER_ADMIN" ? "danger" : r === "ADMIN" ? "info" : "neutral";

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><UserCog className="h-6 w-6" /></div>
          <div>
            <h1 className="text-2xl font-extrabold text-ink-900">{t("الموظفون", "Staff")}</h1>
            <p className="text-sm text-ink-500">{t(`${staff.length} موظف`, `${staff.length} staff members`)}</p>
          </div>
        </div>
        <Link href="/admin/staff/new">
          <Button icon={<Plus className="h-4 w-4" />}>{t("موظف جديد", "New Staff")}</Button>
        </Link>
      </div>

      {staff.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><UserCog className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{t("لا موظفون بعد.", "No staff members yet.")}</p></CardBody></Card>
      ) : (
        <Card><CardBody className="p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-ink-200 bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-500">
            <th className="px-4 py-3 text-start">{t("الاسم", "Name")}</th>
            <th className="px-4 py-3 text-start">{t("الدور", "Staff Role")}</th>
            <th className="px-4 py-3 text-start">{t("الحالة", "Status")}</th>
            <th className="px-4 py-3 text-start">{t("تجاوزات", "Overrides")}</th>
            <th className="px-4 py-3 text-start">{t("التاريخ", "Joined")}</th>
            <th className="px-4 py-3 text-end">{t("إجراء", "Action")}</th>
          </tr></thead>
          <tbody className="divide-y divide-ink-100">
            {staff.map((s: any) => (
              <tr key={s.id} className="hover:bg-ink-50/50">
                <td className="px-4 py-3">
                  <Link href={`/admin/staff/${s.id}`} className="group flex items-center gap-2">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-bold text-ink-700">{s.name.slice(0, 1)}</div>
                    <div><div className="truncate text-sm font-semibold text-ink-900 group-hover:text-brand-700">{s.name}</div>{s.email && <div className="truncate text-xs text-ink-500">{s.email}</div>}</div>
                  </Link>
                </td>
                <td className="px-4 py-3"><Badge tone={roleTone(s.staffRole) as any}>{s.staffRole ?? "ADMIN"}</Badge></td>
                <td className="px-4 py-3">
                  {s.revokedAt ? <Badge tone="danger" icon={<ShieldAlert className="h-3 w-3" />}>{t("موقوف", "Suspended")}</Badge> : <Badge tone="success" icon={<ShieldCheck className="h-3 w-3" />}>{t("نشط", "Active")}</Badge>}
                </td>
                <td className="px-4 py-3 text-xs text-ink-500">{s._count.staffPermissions > 0 ? `${s._count.staffPermissions}` : "—"}</td>
                <td className="px-4 py-3 text-xs text-ink-500">{s.createdAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</td>
                <td className="px-4 py-3 text-end"><Link href={`/admin/staff/${s.id}`}><button className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-50">{t("إدارة", "Manage")}<ArrowIcon className="h-3 w-3" /></button></Link></td>
              </tr>
            ))}
          </tbody>
        </table></div></CardBody></Card>
      )}
    </div>
  );
}
