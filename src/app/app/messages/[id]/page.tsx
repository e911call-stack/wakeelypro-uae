"use client";

import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { useSession } from "@/lib/session-provider";
import { useLocale } from "@/lib/locale-provider";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { showToast } from "@/components/ui/toast";
import { Send, ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";

type Message = {
  id: string;
  body: string;
  createdAt: string;
  sender: { id: string; name: string };
};

type Conversation = {
  id: string;
  clientUser: { id: string; name: string };
  lawyer: { id: string; user: { name: string } } | null;
  matter: { id: string; title: string } | null;
  messages: Message[];
};

/**
 * Conversation detail — migrated from /dashboard/messages/[id].
 *
 * Client component (uses hooks for the live message send/receive loop).
 * The actual authorization (user can only access their own conversation)
 * is enforced server-side by /api/messages/[id] — this component just
 * renders whatever the API returns.
 */
export default function ConversationPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useSession();
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const t = (ar: string, en: string) => (isAr ? ar : en);
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/messages/${id}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.conversation) setConversation(data.conversation);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation?.messages.length]);

  async function send() {
    if (!body.trim() || !conversation) return;
    setSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: conversation.id, body }),
      });
      const data = await res.json();
      if (res.ok) {
        setBody("");
        fetch(`/api/messages/${id}`)
          .then((r) => r.json())
          .then((d) => d.conversation && setConversation(d.conversation));
      } else {
        showToast({ variant: "danger", title: t("فشل الإرسال", "Send failed"), description: data.error });
      }
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <div className="container-page py-12">
        <div className="mx-auto max-w-2xl text-center text-ink-500">
          <Loader2 className="mx-auto h-6 w-6 animate-spin" />
        </div>
      </div>
    );
  }
  if (!conversation) {
    return (
      <div className="container-page py-12" dir={isAr ? "rtl" : "ltr"}>
        <div className="mx-auto max-w-2xl">
          <p className="text-ink-600">
            {t("المحادثة غير موجودة أو لا تملك صلاحية الوصول إليها.", "Conversation not found or you don't have access.")}
          </p>
          <Link href="/app/messages" className="mt-3 inline-flex items-center gap-1 text-brand-700">
            <BackIcon className="h-4 w-4" />
            {t("العودة إلى الرسائل", "Back to messages")}
          </Link>
        </div>
      </div>
    );
  }

  const otherParty =
    conversation.clientUser.id === user?.id ? (conversation.lawyer?.user.name ?? (isAr ? "محامٍ" : "Attorney")) : conversation.clientUser.name;

  return (
    <div className="container-page py-6 lg:py-8" dir={isAr ? "rtl" : "ltr"}>
      <div className="mx-auto max-w-2xl">
        <Link href="/app/messages" className="mb-4 inline-flex items-center gap-1 text-sm text-ink-600 hover:text-ink-900">
          <BackIcon className="h-4 w-4" />
          {t("العودة إلى الرسائل", "Back to messages")}
        </Link>

        <Card>
          <CardBody>
            <div className="mb-4 border-b border-ink-100 pb-3">
              <h1 className="text-lg font-semibold text-ink-900">{otherParty}</h1>
              {conversation.matter && (
                <p className="mt-0.5 text-xs text-ink-500">
                  {t("بخصوص:", "Regarding:")} {conversation.matter.title}
                </p>
              )}
            </div>

            <div className="max-h-[60vh] space-y-2 overflow-y-auto rounded-xl bg-ink-50 p-3">
              {conversation.messages.length === 0 ? (
                <div className="py-8 text-center text-sm text-ink-500">
                  {t("لا توجد رسائل بعد. اكتب أول رسالة أدناه.", "No messages yet. Write the first one below.")}
                </div>
              ) : (
                conversation.messages.map((m) => {
                  const isMe = m.sender.id === user?.id;
                  return (
                    <div key={m.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${
                          isMe ? "bg-brand-600 text-white" : "bg-white text-ink-900 ring-1 ring-ink-200"
                        }`}
                      >
                        {!isMe && <div className="mb-0.5 text-[10px] opacity-70">{m.sender.name}</div>}
                        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        <div className={`mt-1 text-[10px] ${isMe ? "text-brand-100" : "text-ink-400"}`}>
                          {new Date(m.createdAt).toLocaleTimeString(isAr ? "ar-AE" : "en-US", { hour: "2-digit", minute: "2-digit" })}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="mt-3 flex items-end gap-2">
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={2}
                placeholder={t("اكتب رسالتك...", "Type your message...")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
                }}
              />
              <Button
                onClick={send}
                disabled={sending || !body.trim()}
                icon={sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              >
                {t("إرسال", "Send")}
              </Button>
            </div>
            <p className="mt-2 text-xs text-ink-400">
              {t("اضغط Cmd/Ctrl+Enter للإرسال السريع", "Press Cmd/Ctrl+Enter to send quickly")}
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
