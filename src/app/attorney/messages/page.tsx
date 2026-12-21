import Link from "next/link";
import { cookies } from "next/headers";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import { prisma } from "@/lib/db";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MessageSquare } from "lucide-react";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyMessagesPage() {
  const { lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  const conversations = await prisma.conversation.findMany({
    where: { lawyerId }, orderBy: { lastMessageAt: "desc" },
    include: { clientUser: { select: { name: true } }, _count: { select: { messages: { where: { readAt: null, sender: { id: { not: undefined } } } } } } },
    take: 50,
  });

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mb-6 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-100 text-brand-700"><MessageSquare className="h-6 w-6" /></div><div><h1 className="text-2xl font-extrabold text-ink-900">{t("الرسائل", "Messages")}</h1><p className="text-sm text-ink-500">{t(`${conversations.length} محادثة`, `${conversations.length} conversations`)}</p></div></div>
      {conversations.length === 0 ? (
        <Card><CardBody className="py-16 text-center"><MessageSquare className="mx-auto h-12 w-12 text-ink-300" /><p className="mt-4 text-sm font-medium text-ink-600">{t("لا محادثات بعد.", "No conversations yet.")}</p></CardBody></Card>
      ) : (
        <div className="space-y-3">{conversations.map((c: any) => (
          <Link key={c.id} href={`/attorney/messages/${c.id}`}><Card className="hover:border-brand-300"><CardBody className="flex items-center justify-between py-3">
            <div className="flex items-center gap-3"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink-100 text-sm font-bold text-ink-700">{c.clientUser?.name?.slice(0, 1) ?? "?"}</div>
              <div><div className="text-sm font-semibold text-ink-900">{c.clientUser?.name ?? "—"}</div><div className="text-xs text-ink-500">{c.kind}</div></div></div>
            <div className="flex items-center gap-2">{c._count?.messages > 0 && <Badge tone="danger">{c._count.messages}</Badge>}{c.lastMessageAt && <span className="text-xs text-ink-400">{c.lastMessageAt.toLocaleDateString(isAr ? "ar-AE" : "en-US")}</span>}</div>
          </CardBody></Card></Link>
        ))}</div>
      )}
    </div>
  );
}
