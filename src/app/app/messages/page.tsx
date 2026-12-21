import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatRelativeTime } from "@/lib/utils";
import Link from "next/link";
import { MessageSquare, FileText } from "lucide-react";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

async function getLocale(): Promise<"ar" | "en"> {
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") return raw;
  } catch {}
  return "ar";
}

/**
 * User messages — migrated from /dashboard/messages.
 *
 * Lists all conversations where the user is the client OR the assigned
 * lawyer (attorneys can also use the user shell). Scoped to session.id
 * server-side; never trusts client-supplied IDs.
 */
export default async function UserMessagesPage() {
  const session = await requireSession();
  const locale = await getLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);

  let conversations: Array<{
    id: string;
    kind: string;
    lastMessageAt: Date | null;
    createdAt: Date;
    clientUser: { id: string; name: string };
    lawyer: { id: string; user: { name: string } } | null;
    matter: { id: string; title: string } | null;
    messages: Array<{ body: string; createdAt: Date; senderId: string }>;
  }> = [];
  try {
    const where: Record<string, unknown> =
      session.role === "LAWYER" && session.lawyerId
        ? { OR: [{ clientUserId: session.id }, { lawyerId: session.lawyerId }] }
        : { clientUserId: session.id };
    conversations = await prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: "desc" },
      take: 50,
      include: {
        messages: { take: 1, orderBy: { createdAt: "desc" }, select: { body: true, createdAt: true, senderId: true } },
        clientUser: { select: { id: true, name: true } },
        lawyer: { include: { user: { select: { name: true } } } },
        matter: { select: { id: true, title: true } },
      },
    });
  } catch {
    // ignore — show empty state
  }

  return (
    <div className="container-page py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-ink-900">{t("الرسائل", "Messages")}</h1>
          <p className="text-sm text-ink-600">
            {t("محادثاتك مع المحامين.", "Your conversations with attorneys.")}
          </p>
        </div>

        {conversations.length === 0 ? (
          <Card>
            <CardBody>
              <div className="py-12 text-center">
                <MessageSquare className="mx-auto h-12 w-12 text-ink-300" />
                <h2 className="mt-4 text-lg font-semibold text-ink-900">
                  {t("لا توجد محادثات بعد", "No conversations yet")}
                </h2>
                <p className="mt-1 text-sm text-ink-500">
                  {t("ابدأ محادثة من صفحة محامٍ.", "Start a conversation from an attorney's profile.")}
                </p>
                <Link href="/lawyers" className="mt-4 inline-block">
                  <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700">
                    {t("اعثر على محامٍ", "Find an attorney")}
                  </button>
                </Link>
              </div>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-2">
            {conversations.map((c) => {
              const lastMsg = c.messages[0];
              const otherParty =
                c.clientUser.id === session.id ? (c.lawyer?.user.name ?? (isAr ? "محامٍ" : "Attorney")) : c.clientUser.name;
              return (
                <Link key={c.id} href={`/app/messages/${c.id}`}>
                  <Card className="cursor-pointer transition-shadow hover:shadow-md">
                    <CardBody>
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink-900">{otherParty}</span>
                            {c.matter && (
                              <Badge tone="neutral" icon={<FileText className="h-3 w-3" />}>
                                {c.matter.title.slice(0, 30)}
                              </Badge>
                            )}
                          </div>
                          {lastMsg && (
                            <p className="mt-1 text-sm text-ink-600 line-clamp-1">
                              {lastMsg.senderId === session.id ? (isAr ? "أنت: " : "You: ") : ""}
                              {lastMsg.body}
                            </p>
                          )}
                        </div>
                        <div className="text-xs text-ink-500">
                          {c.lastMessageAt ? formatRelativeTime(c.lastMessageAt) : formatRelativeTime(c.createdAt)}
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
