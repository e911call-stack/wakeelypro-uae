import "server-only";
import { prisma } from "@/lib/db";

/**
 * Matter timeline aggregator.
 *
 * Combines events from multiple sources into a single chronological feed:
 *   - MatterWorkflow steps (status changes: pending → in_progress → completed)
 *   - MatterDocuments (uploaded)
 *   - Conversations + Messages (sent/received)
 *   - AuditLog entries for this matter
 *   - Lead events (inquiry submitted, accepted, etc.)
 *   - Appointment events (booked, completed, cancelled)
 *
 * Each event has: type, title (ar/en), description, timestamp, actorName.
 * Sorted descending (most recent first).
 *
 * SECURITY: caller must verify access to the matter BEFORE calling this.
 * This function trusts the matterId — it does NOT re-check authorization.
 */

export interface TimelineEvent {
  id: string;
  type:
    | "matter_created"
    | "workflow_step"
    | "document_uploaded"
    | "message_sent"
    | "inquiry_submitted"
    | "appointment_booked"
    | "appointment_completed"
    | "analysis_ready"
    | "lawyer_assigned"
    | "audit";
  titleAr: string;
  titleEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  timestamp: Date;
  actorName?: string;
  actorRole?: "client" | "lawyer" | "admin" | "system";
}

export async function getMatterTimeline(matterId: string): Promise<TimelineEvent[]> {
  const events: TimelineEvent[] = [];

  // First fetch the matter (need its analysisId for related queries).
  const matter = await prisma.legalMatter.findUnique({
    where: { id: matterId },
    select: {
      id: true,
      title: true,
      createdAt: true,
      clientId: true,
      lawyerId: true,
      analysisId: true,
      client: { select: { name: true } },
      lawyer: { include: { user: { select: { name: true } } } },
    },
  });

  if (!matter) return events;

  // Now fetch related entities in parallel (we have matter.analysisId).
  const analysisId = matter.analysisId;
  const [workflowSteps, documents, messages, auditLogs, leads, appointments] = await Promise.all([
    prisma.matterStep.findMany({
      where: { workflow: { matterId } },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        nameAr: true,
        nameEn: true,
        status: true,
        updatedAt: true,
        completedAt: true,
      },
    }),
    prisma.matterDocument.findMany({
      where: { matterId },
      orderBy: { createdAt: "desc" },
      select: { id: true, fileName: true, createdAt: true, uploadedById: true },
    }),
    prisma.message.findMany({
      where: { conversation: { matterId } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        body: true,
        createdAt: true,
        senderId: true,
        sender: { select: { name: true, role: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { entity: "LegalMatter", entityId: matterId },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, action: true, reasonCode: true, createdAt: true, actorId: true },
    }),
    prisma.lead.findMany({
      where: { analysisId: analysisId ?? undefined },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        createdAt: true,
        respondedAt: true,
        lawyer: { include: { user: { select: { name: true } } } },
      },
    }),
    prisma.appointment.findMany({
      where: { analysisId: analysisId ?? undefined },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        status: true,
        startAt: true,
        createdAt: true,
        completedAt: true,
        cancelledAt: true,
        lawyer: { include: { user: { select: { name: true } } } },
      },
    }),
  ]);

  // 1. Matter created
  events.push({
    id: `matter-created-${matter.id}`,
    type: "matter_created",
    titleAr: "تم إنشاء القضية",
    titleEn: "Matter created",
    descriptionAr: matter.title,
    descriptionEn: matter.title,
    timestamp: matter.createdAt,
    actorName: matter.client.name,
    actorRole: "client",
  });

  // 2. Lawyer assigned (if any)
  if (matter.lawyer) {
    events.push({
      id: `lawyer-assigned-${matter.id}`,
      type: "lawyer_assigned",
      titleAr: "تم إسناد محامٍ",
      titleEn: "Attorney assigned",
      descriptionAr: matter.lawyer.user.name,
      descriptionEn: matter.lawyer.user.name,
      timestamp: matter.lawyer.user.name ? matter.createdAt : matter.createdAt, // Best we have
      actorName: matter.lawyer.user.name,
      actorRole: "lawyer",
    });
  }

  // 3. Workflow steps
  for (const step of workflowSteps) {
    if (step.status === "completed" && step.completedAt) {
      events.push({
        id: `step-${step.id}`,
        type: "workflow_step",
        titleAr: `إجراء مكتمل: ${step.nameAr}`,
        titleEn: `Step completed: ${step.nameEn}`,
        timestamp: step.completedAt,
        actorRole: "system",
      });
    } else if (step.status === "in_progress") {
      events.push({
        id: `step-${step.id}`,
        type: "workflow_step",
        titleAr: `إجراء قيد التنفيذ: ${step.nameAr}`,
        titleEn: `Step in progress: ${step.nameEn}`,
        timestamp: step.updatedAt,
        actorRole: "system",
      });
    }
  }

  // 4. Documents uploaded
  for (const doc of documents) {
    events.push({
      id: `doc-${doc.id}`,
      type: "document_uploaded",
      titleAr: "تم رفع مستند",
      titleEn: "Document uploaded",
      descriptionAr: doc.fileName,
      descriptionEn: doc.fileName,
      timestamp: doc.createdAt,
      actorRole: "client",
    });
  }

  // 5. Messages
  for (const msg of messages) {
    events.push({
      id: `msg-${msg.id}`,
      type: "message_sent",
      titleAr: msg.sender?.name ? `رسالة من ${msg.sender.name}` : "رسالة",
      titleEn: msg.sender?.name ? `Message from ${msg.sender.name}` : "Message",
      descriptionAr: msg.body.slice(0, 100) + (msg.body.length > 100 ? "…" : ""),
      descriptionEn: msg.body.slice(0, 100) + (msg.body.length > 100 ? "…" : ""),
      timestamp: msg.createdAt,
      actorName: msg.sender?.name,
      actorRole: msg.sender?.role === "LAWYER" ? "lawyer" : msg.sender?.role === "ADMIN" ? "admin" : "client",
    });
  }

  // 6. Inquiry events
  for (const lead of leads) {
    events.push({
      id: `lead-${lead.id}-created`,
      type: "inquiry_submitted",
      titleAr: lead.lawyer
        ? `تم إرسال استفسار إلى ${lead.lawyer.user.name}`
        : "تم إرسال استفسار",
      titleEn: lead.lawyer
        ? `Inquiry sent to ${lead.lawyer.user.name}`
        : "Inquiry sent",
      timestamp: lead.createdAt,
      actorRole: "client",
    });
    if (lead.respondedAt) {
      events.push({
        id: `lead-${lead.id}-responded`,
        type: "inquiry_submitted",
        titleAr: lead.lawyer
          ? `${lead.lawyer.user.name} رد على استفسارك`
          : "رد المحامي على استفسارك",
        titleEn: lead.lawyer
          ? `${lead.lawyer.user.name} responded to your inquiry`
          : "Attorney responded to your inquiry",
        timestamp: lead.respondedAt,
        actorName: lead.lawyer?.user.name,
        actorRole: "lawyer",
      });
    }
  }

  // 7. Appointment events
  for (const appt of appointments) {
    events.push({
      id: `appt-${appt.id}-booked`,
      type: "appointment_booked",
      titleAr: appt.lawyer
        ? `تم حجز موعد مع ${appt.lawyer.user.name}`
        : "تم حجز موعد",
      titleEn: appt.lawyer
        ? `Appointment booked with ${appt.lawyer.user.name}`
        : "Appointment booked",
      descriptionAr: appt.startAt.toLocaleString("ar-AE", { dateStyle: "medium", timeStyle: "short" }),
      descriptionEn: appt.startAt.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
      timestamp: appt.createdAt,
      actorRole: "client",
    });
    if (appt.completedAt) {
      events.push({
        id: `appt-${appt.id}-completed`,
        type: "appointment_completed",
        titleAr: "اكتمل الموعد",
        titleEn: "Appointment completed",
        timestamp: appt.completedAt,
        actorRole: "system",
      });
    }
    if (appt.cancelledAt) {
      events.push({
        id: `appt-${appt.id}-cancelled`,
        type: "appointment_completed",
        titleAr: "تم إلغاء الموعد",
        titleEn: "Appointment cancelled",
        timestamp: appt.cancelledAt,
        actorRole: "system",
      });
    }
  }

  // 8. Audit log entries (generic — captures anything we missed)
  for (const log of auditLogs) {
    // Skip if we already have a more specific event for this timestamp
    // (audit logs can duplicate the events above)
    events.push({
      id: `audit-${log.id}`,
      type: "audit",
      titleAr: log.action,
      titleEn: log.action,
      descriptionAr: log.reasonCode ?? undefined,
      descriptionEn: log.reasonCode ?? undefined,
      timestamp: log.createdAt,
      actorRole: "system",
    });
  }

  // Sort by timestamp descending (most recent first)
  events.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

  return events;
}

/**
 * Derive the "next action" for a matter based on its current state.
 * Returns null if the matter is resolved/closed.
 *
 * Logic:
 *   - new_matter → "Describe your situation"
 *   - intake → "Complete the AI intake"
 *   - awaiting_documents → "Upload documents"
 *   - lawyer_requested → "Wait for attorney response"
 *   - lawyer_assigned → "Contact your attorney"
 *   - consultation_scheduled → "Attend your consultation"
 *   - active → "Follow up on progress"
 *   - resolved/closed → null
 */
export function getNextAction(status: string): {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  href: string;
} | null {
  switch (status) {
    case "new_matter":
      return {
        titleAr: "صف موقفك القانوني",
        titleEn: "Describe your legal situation",
        descriptionAr: "ابدأ بوصف قضيتك للحصول على فهم أوضح.",
        descriptionEn: "Start by describing your case for clearer understanding.",
        href: "/intake",
      };
    case "intake":
      return {
        titleAr: "أكمل التحليل الذكي",
        titleEn: "Complete the AI intake",
        descriptionAr: "أكمل عملية التحليل الذكي لفهم خياراتك.",
        descriptionEn: "Complete the AI intake to understand your options.",
        href: "/intake",
      };
    case "awaiting_documents":
      return {
        titleAr: "ارفع المستندات المطلوبة",
        titleEn: "Upload required documents",
        descriptionAr: "ارفع المستندات المتعلقة بقضيتك لإكمال التحليل.",
        descriptionEn: "Upload documents related to your case to complete the analysis.",
        href: "/app/documents",
      };
    case "lawyer_requested":
      return {
        titleAr: "بانتظار رد المحامي",
        titleEn: "Wait for attorney response",
        descriptionAr: "تم إرسال طلبك للمحامي. ستصلك إشعار عند الرد.",
        descriptionEn: "Your request was sent to the attorney. You'll be notified when they respond.",
        href: "/app/inquiries",
      };
    case "lawyer_assigned":
      return {
        titleAr: "تواصل مع محاميك",
        titleEn: "Contact your attorney",
        descriptionAr: "راسل محاميك لبدء العمل على قضيتك.",
        descriptionEn: "Message your attorney to start working on your case.",
        href: "/app/messages",
      };
    case "consultation_scheduled":
      return {
        titleAr: "احضر استشارتك",
        titleEn: "Attend your consultation",
        descriptionAr: "لديك استشارة مجدولة. تأكد من الحضور في الوقت المحدد.",
        descriptionEn: "You have a scheduled consultation. Make sure to attend on time.",
        href: "/appointments",
      };
    case "active":
      return {
        titleAr: "تابع تقدم قضيتك",
        titleEn: "Follow up on your case progress",
        descriptionAr: "راجع آخر تحديثات قضيتك وتواصل مع محاميك.",
        descriptionEn: "Review your case updates and communicate with your attorney.",
        href: "#timeline",
      };
    case "resolved":
    case "closed":
      return null;
    default:
      return null;
  }
}
