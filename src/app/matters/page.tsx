import Link from "next/link";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/utils";
import { Plus, FileText, Gavel, Clock, AlertCircle } from "lucide-react";

export const dynamic = "force-dynamic";

async function getMatters(userId: string, role: string, lawyerId?: string) {
  try {
    const where: Record<string, unknown> =
      role === "ADMIN"
        ? {}
        : role === "LAWYER" && lawyerId
          ? { lawyerId }
          : { clientId: userId };
    return await prisma.legalMatter.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        practiceArea: true,
        jurisdiction: true,
        client: { select: { id: true, name: true } },
        lawyer: { include: { user: { select: { name: true } } } },
        _count: { select: { documents: true, conversations: true } },
      },
    });
  } catch {
    return [];
  }
}

const statusLabels: Record<string, { ar: string; en: string; tone: "neutral" | "info" | "success" | "warning" | "danger" }> = {
  new_matter: { ar: "جديدة", en: "New", tone: "info" },
  intake: { ar: "تحليل", en: "Intake", tone: "info" },
  awaiting_documents: { ar: "بانتظار المستندات", en: "Awaiting docs", tone: "warning" },
  lawyer_requested: { ar: "تم طلب محامٍ", en: "Lawyer requested", tone: "warning" },
  lawyer_assigned: { ar: "تم إسناد محامٍ", en: "Lawyer assigned", tone: "info" },
  consultation_scheduled: { ar: "استشارة مجدولة", en: "Consultation scheduled", tone: "info" },
  active: { ar: "نشطة", en: "Active", tone: "info" },
  resolved: { ar: "تم الحل", en: "Resolved", tone: "success" },
  closed: { ar: "مغلقة", en: "Closed", tone: "neutral" },
};

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

/**
 * Matters list page — bilingual.
 *
 * Lists the user's legal matters (or all matters for admin/lawyer).
 * Scoped by session.id for citizens, by lawyerId for attorneys, all for admins.
 */
export default async function MattersPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const matters = await getMatters(session.id, session.role, session.lawyerId);

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-ink-900 sm:text-3xl">
              {t("قضاياي الخاصة", "My Matters")}
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              {t(
                "القضايا القانونية الخاصة — يراها فقط أنت والمحامون المُسنَدون.",
                "Your private legal matters — visible only to you and assigned attorneys.",
              )}
            </p>
          </div>
          <Link href="/intake">
            <Button icon={<Plus className="h-4 w-4" />}>
              {t("قضية جديدة", "New matter")}
            </Button>
          </Link>
        </div>

        {matters.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <FileText className="mx-auto h-12 w-12 text-ink-300" />
                <h2 className="mt-4 text-lg font-semibold text-ink-900">
                  {t("لا توجد قضايا خاصة بعد", "No matters yet")}
                </h2>
                <p className="mt-1 text-sm text-ink-600">
                  {t(
                    "ابدأ بتحليل ذكي لإنشاء قضية خاصة.",
                    "Start with an AI intake to create a matter.",
                  )}
                </p>
                <Link href="/intake" className="mt-4 inline-block">
                  <Button>
                    {t("ابدأ استشارة ذكية", "Start AI intake")}
                  </Button>
                </Link>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            {matters.map((m) => {
              const status = statusLabels[m.status] ?? { ar: m.status, en: m.status, tone: "neutral" as const };
              return (
                <Link key={m.id} href={`/matters/${m.id}`}>
                  <Card className="cursor-pointer transition-shadow hover:shadow-md">
                    <CardBody>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-ink-900">{m.title}</h3>
                            <Badge tone={status.tone}>{isAr ? status.ar : status.en}</Badge>
                            {m.urgency === "high" && (
                              <Badge tone="danger" icon={<AlertCircle className="h-3 w-3" />}>
                                {t("عاجل", "Urgent")}
                              </Badge>
                            )}
                          </div>
                          {m.facts && <p className="mt-1 line-clamp-2 text-sm text-ink-600">{m.facts}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-500">
                            {m.practiceArea && (
                              <span>{isAr ? m.practiceArea.nameAr : m.practiceArea.nameEn}</span>
                            )}
                            {m.city && <span>· {m.city}</span>}
                            {m.lawyer && (
                              <span className="flex items-center gap-1">
                                · <Gavel className="h-3 w-3" /> {m.lawyer.user.name}
                              </span>
                            )}
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {formatRelativeTime(m.createdAt)}
                            </span>
                            <span>· {m._count.documents} {t("مستند", "docs")}</span>
                            <span>· {m._count.conversations} {t("محادثة", "conversations")}</span>
                          </div>
                        </div>
                      </div>
                    </CardBody>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
