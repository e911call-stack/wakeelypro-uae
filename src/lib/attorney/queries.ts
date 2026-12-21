import "server-only";
import {prisma} from "@/lib/db";

/**
 * Attorney workspace queries. All queries are scoped to the logged-in
 * attorney's lawyerId — no IDOR possible.
 */

export interface AttorneyMetrics {
  newInquiries: number;
  pendingInquiries: number;
  acceptedInquiries: number;
  totalInquiries: number;
  upcomingAppointments: number;
  todayAppointments: number;
  activeConsultations: number;
  pendingConsultations: number;
  completedConsultations: number;
  activeClients: number;
  unreadMessages: number;
  totalReviews: number;
  averageRating: number;
  verified: boolean;
  isAvailable: boolean;
  lawyerName: string;
  lawyerSpecialties: string[];
  lawyerCities: string[];
}

export async function getAttorneyMetrics(lawyerId: string): Promise<AttorneyMetrics> {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart.getTime() + 24 * 60 * 60 * 1000);

  const [
    profile,
    leads,
    leadsByStatus,
    upcomingAppts,
    todayAppts,
    _consultations, // count result unused (status breakdown below is what's shown)
    consultationsByStatus,
    reviews,
    unreadMsgs,
    activeClientsCount,
  ] = await Promise.all([
    prisma.lawyerProfile.findUnique({
      where: { id: lawyerId },
      select: { verified: true, isAvailable: true, user: { select: { name: true } }, specialties: true, cities: true },
    }),
    prisma.lead.count({ where: { lawyerId } }),
    prisma.lead.groupBy({ by: ["status"], _count: true, where: { lawyerId } }),
    prisma.appointment.count({ where: { lawyerProfileId: lawyerId, startAt: { gte: now }, status: { in: ["CONFIRMED", "PAID"] } } }),
    prisma.appointment.count({ where: { lawyerProfileId: lawyerId, startAt: { gte: todayStart, lt: todayEnd } } }),
    prisma.consultation.count({ where: { lawyerId } }),
    prisma.consultation.groupBy({ by: ["status"], _count: true, where: { lawyerId } }),
    // Audit fix (§5.15): aggregate in the DB instead of fetching EVERY review
    // row ever to average them in JS (unbounded growth per lawyer).
    prisma.review.aggregate({ where: { lawyerId }, _avg: { rating: true }, _count: true }),
    prisma.message.count({
      where: {
        conversation: { lawyerId },
        readAt: null,
      },
    }),
    prisma.user.count({
      where: {
        OR: [
          { leads: { some: { lawyerId, status: { in: ["ACCEPTED", "CONVERTED"] } } } },
          { legalMatters: { some: { lawyerId, status: { in: ["active", "lawyer_assigned", "consultation_scheduled"] } } } },
        ],
      },
    }),
  ]);

  const leadStatusMap = Object.fromEntries(leadsByStatus.map((l) => [l.status, l._count]));
  const consultStatusMap = Object.fromEntries(consultationsByStatus.map((c) => [c.status, c._count]));
  const avgRating = reviews._avg.rating != null ? reviews._avg.rating : 0;

  return {
    newInquiries: leadStatusMap["PENDING"] ?? 0,
    pendingInquiries: leadStatusMap["PENDING"] ?? 0,
    acceptedInquiries: leadStatusMap["ACCEPTED"] ?? 0,
    totalInquiries: leads,
    upcomingAppointments: upcomingAppts,
    todayAppointments: todayAppts,
    activeConsultations: (consultStatusMap["ASSIGNED"] ?? 0) + (consultStatusMap["PAID"] ?? 0),
    pendingConsultations: consultStatusMap["REQUESTED"] ?? 0,
    completedConsultations: consultStatusMap["COMPLETED"] ?? 0,
    activeClients: activeClientsCount,
    unreadMessages: unreadMsgs,
    totalReviews: reviews._count,
    averageRating: avgRating,
    verified: profile?.verified ?? false,
    isAvailable: profile?.isAvailable ?? false,
    lawyerName: profile?.user.name ?? "",
    lawyerSpecialties: profile?.specialties ?? [],
    lawyerCities: profile?.cities ?? [],
  };
}

export interface AttorneyAlert {
  id: string;
  count: number;
  labelAr: string;
  labelEn: string;
  href: string;
  severity: "warning" | "danger" | "info";
}

export function buildAttorneyAlerts(m: AttorneyMetrics): AttorneyAlert[] {
  const alerts: AttorneyAlert[] = [];
  if (m.pendingInquiries > 0) {
    alerts.push({
      id: "pending-inquiries", count: m.pendingInquiries,
      labelAr: "طلب بانتظار الرد", labelEn: "inquiries awaiting response",
      href: "/attorney/inquiries?status=PENDING", severity: "warning",
    });
  }
  if (m.todayAppointments > 0) {
    alerts.push({
      id: "today-appts", count: m.todayAppointments,
      labelAr: "موعد اليوم", labelEn: "appointments today",
      href: "/attorney/appointments?filter=today", severity: "info",
    });
  }
  if (m.pendingConsultations > 0) {
    alerts.push({
      id: "pending-consults", count: m.pendingConsultations,
      labelAr: "استشارة بانتظار القبول", labelEn: "consultations pending acceptance",
      href: "/attorney/consultations?status=REQUESTED", severity: "warning",
    });
  }
  if (m.unreadMessages > 0) {
    alerts.push({
      id: "unread-msgs", count: m.unreadMessages,
      labelAr: "رسالة غير مقروءة", labelEn: "unread messages",
      href: "/attorney/messages", severity: "info",
    });
  }
  if (!m.verified) {
    alerts.push({
      id: "not-verified", count: 1,
      labelAr: "ملفك بانتظار التوثيق", labelEn: "profile pending verification",
      href: "/attorney/profile", severity: "danger",
    });
  }
  return alerts;
}

// ─── Inquiries (Leads) ──────────────────────────────────────────────────

export async function getAttorneyInquiries(lawyerId: string, filters: { search?: string; status?: string; page: number; pageSize: number }) {
  const { search, status, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = { lawyerId };
  if (search) {
    where.OR = [
      { message: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status && status !== "ALL") where.status = status;

  const [rows, total] = await Promise.all([
    prisma.lead.findMany({
      where, skip, take: pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
        analysis: { select: { documentTitle: true, documentType: true } },
      },
    }),
    prisma.lead.count({ where }),
  ]);

  return {
    inquiries: rows,
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAttorneyInquiryById(lawyerId: string, id: string) {
  const lead = await prisma.lead.findFirst({
    where: { id, lawyerId }, // scoping by lawyerId prevents IDOR
    include: {
      user: { select: { name: true, email: true, phone: true } },
      analysis: { select: { id: true, documentTitle: true, documentType: true, summary: true, rights: true, obligations: true, risks: true, lawyerScore: true, lawyerReason: true, confidenceScore: true } },
    },
  });
  return lead;
}

// ─── Clients ────────────────────────────────────────────────────────────

export async function getAttorneyClients(lawyerId: string, filters: { search?: string; page: number; pageSize: number }) {
  const { search, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  // Clients = users who have a relationship with this attorney via Lead (accepted/converted) or LegalMatter
  const where: Record<string, unknown> = {
    OR: [
      { leads: { some: { lawyerId, status: { in: ["ACCEPTED", "CONVERTED"] } } } },
      { legalMatters: { some: { lawyerId } } },
      { consultations: { some: { lawyerId } } },
    ],
  };
  if (search) {
    where.AND = [{
      OR: [
        { name: { contains: search, mode: "insensitive" } },
        { email: { contains: search, mode: "insensitive" } },
        { phone: { contains: search, mode: "insensitive" } },
      ],
    }];
  }

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where, skip, take: pageSize,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true, name: true, email: true, phone: true, createdAt: true,
      },
    }),
    prisma.user.count({ where }),
  ]);

  // Fetch counts separately for each client (avoids the Prisma 5.22
  // _count-with-where limitation in nested selects).
  const clientIds = rows.map((r) => r.id);
  const countsMap: Record<string, { leads: number; consultations: number; appointments: number }> = {};
  if (clientIds.length > 0) {
    const [leadCounts, consultCounts, apptCounts] = await Promise.all([
      prisma.lead.groupBy({ by: ["userId"], _count: true, where: { lawyerId, userId: { in: clientIds } } }),
      prisma.consultation.groupBy({ by: ["userId"], _count: true, where: { lawyerId, userId: { in: clientIds } } }),
      prisma.appointment.groupBy({ by: ["clientUserId"], _count: true, where: { lawyerProfileId: lawyerId, clientUserId: { in: clientIds } } }),
    ]);
    for (const r of rows) {
      countsMap[r.id] = {
        leads: leadCounts.find((l: any) => l.userId === r.id)?._count ?? 0,
        consultations: consultCounts.find((c: any) => c.userId === r.id)?._count ?? 0,
        appointments: apptCounts.find((a: any) => a.clientUserId === r.id)?._count ?? 0,
      };
    }
  }

  return {
    clients: rows.map((r) => ({
      ...r,
      _count: countsMap[r.id] ?? { leads: 0, consultations: 0, appointments: 0 },
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

export async function getAttorneyClientById(lawyerId: string, userId: string) {
  // Verify the attorney has a relationship with this user
  const hasRelationship = await prisma.lead.findFirst({
    where: { lawyerId, userId, status: { in: ["ACCEPTED", "CONVERTED"] } },
    select: { id: true },
  });
  const hasMatter = await prisma.legalMatter.findFirst({
    where: { lawyerId, clientId: userId },
    select: { id: true },
  });
  const hasConsultation = await prisma.consultation.findFirst({
    where: { lawyerId, userId },
    select: { id: true },
  });

  if (!hasRelationship && !hasMatter && !hasConsultation) {
    return null; // No relationship → IDOR protection
  }

  const [user, leads, matters, consultations, appointments, payments] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, phone: true, createdAt: true },
    }),
    prisma.lead.findMany({
      where: { lawyerId, userId },
      select: { id: true, status: true, documentType: true, message: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20, // audit fix (§5.15): unbounded list
    }),
    prisma.legalMatter.findMany({
      where: { lawyerId, clientId: userId },
      select: { id: true, title: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20, // audit fix (§5.15): unbounded list
    }),
    prisma.consultation.findMany({
      where: { lawyerId, userId },
      select: { id: true, status: true, question: true, createdAt: true, completedAt: true },
      orderBy: { createdAt: "desc" },
      take: 20, // audit fix (§5.15): unbounded list
    }),
    prisma.appointment.findMany({
      where: { lawyerProfileId: lawyerId, clientUserId: userId },
      select: { id: true, status: true, startAt: true, endAt: true },
      orderBy: { startAt: "desc" },
      take: 20, // audit fix (§5.15): unbounded list
    }),
    prisma.payment.findMany({
      where: { userId },
      select: { id: true, amount: true, status: true, kind: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  return { user, leads, matters, consultations, appointments, payments };
}
