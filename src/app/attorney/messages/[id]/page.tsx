import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import { requireVerifiedLawyerPage } from "@/lib/session-server";
import {prisma} from "@/lib/db";
import {Card, CardBody} from "@/components/ui/card";
import {Badge} from "@/components/ui/badge";
import {ArrowRight, ArrowLeft} from "lucide-react";
import {MessageReplyForm} from "./reply-form";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try { const c = await cookies(); const raw = c.get("NEXT_LOCALE")?.value; if (raw === "ar" || raw === "en") return raw; } catch {}
  return "ar";
}

export default async function AttorneyMessageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, lawyerId } = await requireVerifiedLawyerPage();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const { id } = await params;

  const conversation = await prisma.conversation.findFirst({ where: { id, lawyerId }, include: { clientUser: { select: { name: true } }, messages: { orderBy: { createdAt: "asc" }, take: 100 } } });
  if (!conversation) notFound();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  // Mark messages from client as read
  await prisma.message.updateMany({ where: { conversationId: id, readAt: null, senderId: { not: session.id } }, data: { readAt: new Date() } }).catch(() => {});

  return (
    <div className="container-page max-w-3xl py-8" dir={isAr ? "rtl" : "ltr"}>
      <a href="/attorney/messages" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 hover:text-ink-900"><BackIcon className="h-3.5 w-3.5" />{t("العودة للرسائل", "Back to Messages")}</a>
      <div className="mb-6 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-full bg-ink-100 text-sm font-bold text-ink-700">{conversation.clientUser?.name?.slice(0, 1) ?? "?"}</div><div><h1 className="text-lg font-bold text-ink-900">{conversation.clientUser?.name ?? "—"}</h1><Badge tone="neutral">{conversation.kind}</Badge></div></div>
      <Card className="mb-4"><CardBody className="space-y-3 max-h-[500px] overflow-y-auto">
        {conversation.messages.map((m: any) => (
          <div key={m.id} className={`flex ${m.senderId === session.id ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${m.senderId === session.id ? "bg-brand-600 text-white" : "bg-ink-100 text-ink-900"}`}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              <div className={`mt-1 text-xs ${m.senderId === session.id ? "text-brand-100" : "text-ink-400"}`}>{new Date(m.createdAt).toLocaleString(isAr ? "ar-AE" : "en-US")}{m.readAt && m.senderId !== session.id && ` · ${t("مقروء", "Read")}`}</div>
            </div>
          </div>
        ))}
        {conversation.messages.length === 0 && <p className="py-8 text-center text-sm text-ink-400">{t("لا رسائل بعد.", "No messages yet.")}</p>}
      </CardBody></Card>
      <MessageReplyForm conversationId={id} isAr={isAr} />
    </div>
  );
}
