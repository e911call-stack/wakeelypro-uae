import "server-only";
import { prisma } from "./db";
import type { NotificationKind } from "@prisma/client";

export interface CreateNotificationInput {
  userId: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  link?: string;
  metadata?: Record<string, unknown>;
}

export async function notify(input: CreateNotificationInput): Promise<void> {
  try {
    await prisma.notification.create({
      data: {
        userId: input.userId,
        kind: input.kind,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        metadata: (input.metadata as object) ?? undefined,
      },
    });
  } catch (e) {
    console.warn("[notify] failed:", e instanceof Error ? e.message : String(e));
  }
}

export async function getUnreadCount(userId: string): Promise<number> {
  try {
    return await prisma.notification.count({
      where: { userId, readAt: null },
    });
  } catch {
    return 0;
  }
}

export async function markRead(notificationId: string, userId: string): Promise<void> {
  try {
    await prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { readAt: new Date() },
    });
  } catch {
    // ignore
  }
}

export async function markAllRead(userId: string): Promise<void> {
  try {
    await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  } catch {
    // ignore
  }
}
