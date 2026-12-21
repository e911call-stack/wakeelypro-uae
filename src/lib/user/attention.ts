import "server-only";
import { prisma } from "@/lib/db";

/**
 * User "Needs Your Attention" aggregator.
 *
 * Returns a unified, prioritized feed of items that need the user's action,
 * pulled from multiple DB models in parallel:
 *
 *   - AI analyses that are ready (status=PENDING review by lawyer, or APPROVED)
 *   - Pending attorney inquiries (Lead status=PENDING)
 *   - Upcoming appointments (next 7 days, status=PAID/CONFIRMED)
 *   - Unread messages from attorneys
 *   - Documents that finished processing (status=PROCESSED or REVIEWED)
 *
 * Each item has:
 *   - id (for linking)
 *   - type (analysis_ready | inquiry_pending | appointment_upcoming | message_unread | document_ready)
 *   - title (Arabic + English)
 *   - description (Arabic + English)
 *   - href (where to click through)
 *   - priority (1=highest, 5=lowest)
 *   - createdAt (for sorting + "time ago" display)
 *
 * The feed is capped at 20 items — enough to fill the dashboard card without
 * overwhelming the user. Items are sorted by priority then by createdAt desc.
 *
 * SECURITY: every query is scoped by `userId` derived from the session.
 * We never trust a client-supplied userId.
 */

export type AttentionItemType =
  | "analysis_ready"
  | "inquiry_pending"
  | "appointment_upcoming"
  | "message_unread"
  | "document_ready";

export interface AttentionItem {
  id: string;
  type: AttentionItemType;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  href: string;
  priority: number;       // 1 = highest
  createdAt: Date;
  /** Optional metadata for rendering (e.g. attorney name, appointment time) */
  metadata?: Record<string, unknown>;
}

export interface AttentionFeed {
  items: AttentionItem[];
  counts: {
    total: number;
    analysis_ready: number;
    inquiry_pending: number;
    appointment_upcoming: number;
    message_unread: number;
    document_ready: number;
  };
}

/**
 * Build the "Needs Your Attention" feed for a user.
 *
 * Runs 5 queries in parallel (one per item type), then merges + sorts.
 * The whole thing takes ~50-100ms on a warm serverless function.
 */
export async function getUserAttentionFeed(userId: string): Promise<AttentionFeed> {
  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [analyses, inquiries, appointments, unreadMessages, documents] = await Promise.all([
    // 1. AI analyses that are ready (PENDING review or APPROVED).
    // PENDING = waiting for lawyer review (user can see the status)
    // APPROVED = lawyer approved it, user should review the final result
    prisma.analysis.findMany({
      where: {
        userId,
        reviewStatus: { in: ["PENDING", "APPROVED"] },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        documentTitle: true,
        reviewStatus: true,
        createdAt: true,
        lawyerScore: true,
      },
    }),

    // 2. Pending attorney inquiries (Lead status=PENDING — waiting for attorney response)
    prisma.lead.findMany({
      where: {
        userId,
        status: "PENDING",
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        message: true,
        createdAt: true,
        lawyer: { select: { id: true, user: { select: { name: true } } } },
      },
    }),

    // 3. Upcoming appointments (next 7 days, status=PAID/CONFIRMED)
    prisma.appointment.findMany({
      where: {
        clientUserId: userId,
        status: { in: ["PAID", "CONFIRMED"] },
        startAt: { gte: now, lte: sevenDaysFromNow },
      },
      orderBy: { startAt: "asc" },
      take: 3,
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        lawyer: { select: { id: true, user: { select: { name: true } } } },
      },
    }),

    // 4. Unread messages (latest message per conversation that isn't from the user)
    prisma.message.findMany({
      where: {
        readAt: null,
        senderId: { not: userId },
        conversation: { clientUserId: userId },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        body: true,
        createdAt: true,
        conversationId: true,
        sender: { select: { name: true } },
      },
    }),

    // 5. Documents that finished processing (PROCESSED or REVIEWED)
    prisma.document.findMany({
      where: {
        userId,
        status: { in: ["PROCESSED", "REVIEWED"] },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        documentType: true,
      },
    }),
  ]);

  const items: AttentionItem[] = [];

  // Analyses
  for (const a of analyses) {
    const isPending = a.reviewStatus === "PENDING";
    items.push({
      id: `analysis-${a.id}`,
      type: "analysis_ready",
      titleAr: isPending ? "تحليلك القانوني قيد المراجعة" : "تحليلك القانوني جاهز",
      titleEn: isPending ? "Your analysis is under review" : "Your analysis is ready",
      descriptionAr: a.documentTitle || "وثيقة قانونية",
      descriptionEn: a.documentTitle || "Legal document",
      href: `/analyses/${a.id}`,
      priority: isPending ? 3 : 1, // APPROVED analyses are highest priority
      createdAt: a.createdAt,
      metadata: { lawyerScore: a.lawyerScore },
    });
  }

  // Inquiries
  for (const lead of inquiries) {
    items.push({
      id: `inquiry-${lead.id}`,
      type: "inquiry_pending",
      titleAr: "طلبك ينتظر رد المحامي",
      titleEn: "Your inquiry is awaiting attorney response",
      descriptionAr: lead.lawyer?.user.name
        ? `إلى ${lead.lawyer.user.name}`
        : "بانتظار الإسناد",
      descriptionEn: lead.lawyer?.user.name
        ? `To ${lead.lawyer.user.name}`
        : "Awaiting assignment",
      href: `/app/inquiries`,
      priority: 2,
      createdAt: lead.createdAt,
    });
  }

  // Appointments
  for (const appt of appointments) {
    const isToday = appt.startAt.toDateString() === now.toDateString();
    const isTomorrow =
      appt.startAt.toDateString() ===
      new Date(now.getTime() + 24 * 60 * 60 * 1000).toDateString();
    items.push({
      id: `appointment-${appt.id}`,
      type: "appointment_upcoming",
      titleAr: isToday
        ? "لديك موعد اليوم"
        : isTomorrow
        ? "لديك موعد غداً"
        : "لديك موعد قادم",
      titleEn: isToday
        ? "You have an appointment today"
        : isTomorrow
        ? "You have an appointment tomorrow"
        : "You have an upcoming appointment",
      descriptionAr: appt.lawyer?.user.name
        ? `مع ${appt.lawyer.user.name} — ${appt.startAt.toLocaleString("ar-AE", { dateStyle: "medium", timeStyle: "short" })}`
        : appt.startAt.toLocaleString("ar-AE", { dateStyle: "medium", timeStyle: "short" }),
      descriptionEn: appt.lawyer?.user.name
        ? `With ${appt.lawyer.user.name} — ${appt.startAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}`
        : appt.startAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
      href: `/appointments`,
      priority: isToday ? 1 : isTomorrow ? 2 : 3,
      createdAt: appt.startAt,
      metadata: { startAt: appt.startAt.toISOString(), status: appt.status },
    });
  }

  // Unread messages
  for (const msg of unreadMessages) {
    items.push({
      id: `message-${msg.id}`,
      type: "message_unread",
      titleAr: msg.sender?.name ? `رسالة جديدة من ${msg.sender.name}` : "رسالة جديدة",
      titleEn: msg.sender?.name ? `New message from ${msg.sender.name}` : "New message",
      descriptionAr: msg.body.slice(0, 80) + (msg.body.length > 80 ? "…" : ""),
      descriptionEn: msg.body.slice(0, 80) + (msg.body.length > 80 ? "…" : ""),
      href: `/app/messages/${msg.conversationId}`,
      priority: 2,
      createdAt: msg.createdAt,
    });
  }

  // Documents ready
  for (const doc of documents) {
    items.push({
      id: `document-${doc.id}`,
      type: "document_ready",
      titleAr: doc.status === "REVIEWED" ? "تمت مراجعة مستندك" : "تمت معالجة مستندك",
      titleEn: doc.status === "REVIEWED" ? "Your document has been reviewed" : "Your document has been processed",
      descriptionAr: doc.title,
      descriptionEn: doc.title,
      href: `/app/documents`,
      priority: 4,
      createdAt: doc.createdAt,
    });
  }

  // Sort by priority (asc), then by createdAt (desc)
  items.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });

  // Cap at 20 items
  const capped = items.slice(0, 20);

  return {
    items: capped,
    counts: {
      total: capped.length,
      analysis_ready: items.filter((i) => i.type === "analysis_ready").length,
      inquiry_pending: items.filter((i) => i.type === "inquiry_pending").length,
      appointment_upcoming: items.filter((i) => i.type === "appointment_upcoming").length,
      message_unread: items.filter((i) => i.type === "message_unread").length,
      document_ready: items.filter((i) => i.type === "document_ready").length,
    },
  };
}
