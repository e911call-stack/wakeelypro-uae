import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireSession } from "@/lib/session-server";
import { handleApiError } from "@/lib/api-error";
import { userCanAccessConversation } from "@/lib/messaging";

export const runtime = "nodejs";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSession();
    const { id } = await params;
    const url = new URL(req.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50)));

    const canAccess = await userCanAccessConversation(id, session.id, session.lawyerId);
    // 404 (not 403) — the helper returns false for both missing and
    // inaccessible conversations, so 404 keeps responses uniform and
    // avoids confirming which conversation IDs exist.
    if (!canAccess) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const conversation = await prisma.conversation.findUnique({
      where: { id },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          take: limit,
          include: { sender: { select: { id: true, name: true } } },
        },
        clientUser: { select: { id: true, name: true } },
        lawyer: { include: { user: { select: { name: true } } } },
        matter: { select: { id: true, title: true } },
      },
    });

    if (!conversation) return NextResponse.json({ error: "not_found" }, { status: 404 });

    let otherSenderIds: string[] = [];
    if (conversation.clientUserId === session.id) {
      if (conversation.lawyerId) {
        const lawyerUser = await prisma.lawyerProfile.findUnique({
          where: { id: conversation.lawyerId },
          select: { userId: true },
        });
        if (lawyerUser) otherSenderIds = [lawyerUser.userId];
      }
    } else {
      otherSenderIds = [conversation.clientUserId];
    }
    if (otherSenderIds.length > 0) {
      await prisma.message.updateMany({
        where: { conversationId: id, senderId: { in: otherSenderIds }, readAt: null },
        data: { readAt: new Date() },
      });
    }

    return NextResponse.json({ conversation });
  } catch (e) {
    return handleApiError("messages.get", e);
  }
}
