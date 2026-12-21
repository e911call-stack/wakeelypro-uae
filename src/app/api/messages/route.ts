import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { enforceRateLimit } from "@/lib/rate-limit";
import { findOrCreateConversation, sendMessage, userCanAccessConversation } from "@/lib/messaging";
import { notify } from "@/lib/notifications";

export const runtime = "nodejs";
export const maxDuration = 60;

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  body: z.string().trim(),
  conversationId: z.string().max(100).optional(),
  matterId: z.string().max(100).optional(),
  lawyerId: z.string().max(100).optional(),
});

export async function GET() {
  try {
    const session = await requireSession();
    const where: Record<string, unknown> = {};
    if (session.role === "LAWYER" && session.lawyerId) {
      where.OR = [{ clientUserId: session.id }, { lawyerId: session.lawyerId }];
    } else {
      where.clientUserId = session.id;
    }

    const conversations = await prisma.conversation.findMany({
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

    return NextResponse.json({ conversations });
  } catch (e) {
    return handleApiError("messages.list", e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    // Audit fix (§5.6): async fail-closed limiter — the sync variant never
    // consulted Upstash and was per-instance only.
    const denied = await enforceRateLimit(req, {
      bucket: "messages",
      identity: session.id,
      perMinute: 20,
      perHour: 200,
    });
    if (denied) return denied;

    const parsed = Schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ error: "body_length" }, { status: 400 });
    const body = parsed.data;
    const text = body.body;
    if (text.length < 1 || text.length > 8000) return NextResponse.json({ error: "body_length" }, { status: 400 });

    let conversationId: string;
    if (body.conversationId) {
      conversationId = String(body.conversationId);
      const canAccess = await userCanAccessConversation(conversationId, session.id, session.lawyerId);
      if (!canAccess) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    } else {
      // Audit fix (§5.6): verify ownership before attaching a matter —
      // otherwise a user could link someone else's matter to a conversation
      // and read its title via the conversation list.
      let matterId: string | undefined;
      if (body.matterId) {
        const matter = await prisma.legalMatter.findUnique({
          where: { id: String(body.matterId) },
          select: { clientId: true },
        });
        if (!matter || matter.clientId !== session.id) {
          return NextResponse.json({ error: "forbidden" }, { status: 403 });
        }
        matterId = String(body.matterId);
      }
      const conv = await findOrCreateConversation({
        clientUserId: session.id,
        lawyerId: body.lawyerId ? String(body.lawyerId) : undefined,
        matterId,
        kind: matterId ? "matter" : "direct",
      });
      conversationId = conv.id;
    }

    const message = await sendMessage({ conversationId, senderId: session.id, body: text });

    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { clientUserId: true, lawyerId: true },
    });
    if (conv) {
      let otherUserId: string | null = null;
      if (conv.clientUserId === session.id) {
        if (conv.lawyerId) {
          const lawyerUser = await prisma.lawyerProfile.findUnique({ where: { id: conv.lawyerId }, select: { userId: true } });
          if (lawyerUser) otherUserId = lawyerUser.userId;
        }
      } else {
        otherUserId = conv.clientUserId;
      }
      if (otherUserId && otherUserId !== session.id) {
        await notify({
          userId: otherUserId,
          kind: "new_message",
          title: "رسالة جديدة",
          body: text.slice(0, 120),
          link: `/dashboard/messages/${conversationId}`,
          metadata: { conversationId, messageId: message.id },
        });
      }
    }

    return NextResponse.json({ message: { id: message.id, createdAt: message.createdAt }, conversationId }, { status: 201 });
  } catch (e) {
    return handleApiError("messages.send", e);
  }
}
