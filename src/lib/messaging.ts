import "server-only";
import { prisma } from "./db";

export async function findOrCreateConversation(args: {
  clientUserId: string;
  lawyerId?: string;
  matterId?: string;
  leadId?: string;
  questionId?: string;
  kind?: "lead" | "matter" | "direct";
}): Promise<{ id: string }> {
  const existing = await prisma.conversation.findFirst({
    where: {
      clientUserId: args.clientUserId,
      lawyerId: args.lawyerId ?? null,
      matterId: args.matterId ?? null,
      leadId: args.leadId ?? null,
      questionId: args.questionId ?? null,
    },
    select: { id: true },
  });
  if (existing) return existing;

  const created = await prisma.conversation.create({
    data: {
      clientUserId: args.clientUserId,
      lawyerId: args.lawyerId ?? null,
      matterId: args.matterId ?? null,
      leadId: args.leadId ?? null,
      questionId: args.questionId ?? null,
      kind: args.kind ?? "direct",
    },
    select: { id: true },
  });
  return created;
}

export async function sendMessage(args: {
  conversationId: string;
  senderId: string;
  body: string;
  attachments?: unknown;
}): Promise<{ id: string; createdAt: Date }> {
  const msg = await prisma.message.create({
    data: {
      conversationId: args.conversationId,
      senderId: args.senderId,
      body: args.body,
      attachments: (args.attachments as object) ?? undefined,
    },
    select: { id: true, createdAt: true },
  });
  await prisma.conversation.update({
    where: { id: args.conversationId },
    data: { lastMessageAt: msg.createdAt },
  });
  return msg;
}

export async function userCanAccessConversation(
  conversationId: string,
  userId: string,
  userLawyerId?: string,
): Promise<boolean> {
  try {
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { clientUserId: true, lawyerId: true },
    });
    if (!conv) return false;
    if (conv.clientUserId === userId) return true;
    if (userLawyerId && conv.lawyerId === userLawyerId) return true;
    return false;
  } catch {
    return false;
  }
}
