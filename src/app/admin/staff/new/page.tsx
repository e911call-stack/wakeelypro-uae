import Link from "next/link";
import { cookies } from "next/headers";
import { requirePermission } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ArrowRight, ArrowLeft, UserCog } from "lucide-react";
import { PromoteStaffForm } from "./promote-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AdminNewStaffPage() {
  await requirePermission("staff:manage");
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  // Find users who are NOT admins yet (candidates for promotion)
  const candidates = await prisma.user.findMany({
    where: { role: { in: ["CITIZEN", "LAWYER"] }, isVerified: true, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, phone: true, role: true },
    take: 100,
  });

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <Link href="/admin/staff" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900">
        <BackIcon className="h-3.5 w-3.5" />
        {t("العودة للموظفين", "Back to Staff")}
      </Link>
      <div className="mb-6 flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><UserCog className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-extrabold text-ink-900">{t("ترقية مستخدم إلى موظف", "Promote User to Staff")}</h1>
          <p className="text-sm text-ink-500">{t("اختر مستخدماً موثّقاً وعيّن له دوراً وظيفياً", "Select a verified user and assign them a staff role")}</p>
        </div>
      </div>
      <Card>
        <CardHeader title={t("بيانات الترقية", "Promotion Details")} />
        <CardBody>
          <PromoteStaffForm candidates={candidates} isAr={isAr} />
        </CardBody>
      </Card>
    </div>
  );
}
