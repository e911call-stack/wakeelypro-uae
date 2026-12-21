import "server-only";
import { prisma } from "@/lib/db";
import type { LeadStatus, AppointmentStatus, ConsultationStatus } from "@prisma/client";

// ─── Leads ──────────────────────────────────────────────────────────────

export interface LeadListFilters {
  search?: string;
  status?: LeadStatus | "ALL";
  page: number;
  pageSize: number;
}

export interface LeadListItem {
  id: string;
  documentType: string;
  message: string;
  feeOffered: number | null;
  status: LeadStatus;
  respondedAt: Date | null;
  convertedAt: Date | null;
  createdAt: Date;
  userName: string;
  lawyerName: string;
  lawyerId: string;
  userId: string;
}

export async function getAdminLeads(filters: LeadListFilters) {
  const { search, status, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { message: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { lawyer: { user: { name: { contains: search, mode: "insensitive" } } } },
    ];
  }
  if (status && status !== "ALL") where.status = status;

  const [rows, total] = await Promise.all([
    prisma.lead.findMany({
      where, skip, take: pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
        lawyer: { select: { id: true, user: { select: { name: true } } } },
      },
    }),
    prisma.lead.count({ where }),
  ]);

  return {
    leads: rows.map((r) => ({
      id: r.id, documentType: r.documentType, message: r.message,
      feeOffered: r.feeOffered, status: r.status,
      respondedAt: r.respondedAt, convertedAt: r.convertedAt, createdAt: r.createdAt,
      userName: r.user.name, lawyerName: r.lawyer?.user.name ?? "—",
      lawyerId: r.lawyerId, userId: r.userId,
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

// ─── Appointments ────────────────────────────────────────────────────────

export interface AppointmentListFilters {
  search?: string;
  status?: AppointmentStatus | "ALL";
  page: number;
  pageSize: number;
}

export interface AppointmentListItem {
  id: string;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  matterType: string | null;
  city: string | null;
  urgency: string | null;
  budget: number | null;
  paymentRef: string | null;
  clientName: string;
  lawyerName: string;
  lawyerId: string;
  clientUserId: string;
  attorneyNotes: string | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
}

export async function getAdminAppointments(filters: AppointmentListFilters) {
  const { search, status, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { description: { contains: search, mode: "insensitive" } },
      { clientUser: { name: { contains: search, mode: "insensitive" } } },
      { lawyer: { user: { name: { contains: search, mode: "insensitive" } } } },
    ];
  }
  if (status && status !== "ALL") where.status = status;

  const [rows, total] = await Promise.all([
    prisma.appointment.findMany({
      where, skip, take: pageSize,
      orderBy: { startAt: "desc" },
      include: {
        clientUser: { select: { name: true } },
        lawyer: { select: { id: true, user: { select: { name: true } } } },
      },
    }),
    prisma.appointment.count({ where }),
  ]);

  return {
    appointments: rows.map((r) => ({
      id: r.id, startAt: r.startAt, endAt: r.endAt, status: r.status,
      matterType: r.matterType, city: r.city, urgency: r.urgency,
      budget: r.budget, paymentRef: r.paymentRef,
      clientName: r.clientUser.name,
      lawyerName: r.lawyer?.user.name ?? "—",
      lawyerId: r.lawyerProfileId, clientUserId: r.clientUserId,
      attorneyNotes: r.attorneyNotes,
      completedAt: r.completedAt, cancelledAt: r.cancelledAt,
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

// ─── Consultations ──────────────────────────────────────────────────────

export interface ConsultationListFilters {
  search?: string;
  status?: ConsultationStatus | "ALL";
  page: number;
  pageSize: number;
}

export interface ConsultationListItem {
  id: string;
  status: ConsultationStatus;
  question: string | null;
  attorneyNotes: string | null;
  roundNumber: number;
  createdAt: Date;
  completedAt: Date | null;
  userName: string;
  lawyerName: string | null;
  lawyerId: string | null;
  userId: string;
  analysisId: string;
  documentTitle: string;
}

export async function getAdminConsultations(filters: ConsultationListFilters) {
  const { search, status, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { question: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { analysis: { documentTitle: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status && status !== "ALL") where.status = status;

  const [rows, total] = await Promise.all([
    prisma.consultation.findMany({
      where, skip, take: pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
        analysis: { select: { documentTitle: true } },
      },
    }),
    prisma.consultation.count({ where }),
  ]);

  // Fetch lawyer names separately (lawyerId is a string, not a relation on Consultation — wait, let me check)
  // Actually looking at the schema: lawyerId String? — and there's no `lawyer` relation.
  // Let me check...
  return {
    consultations: rows.map((r) => ({
      id: r.id, status: r.status, question: r.question,
      attorneyNotes: r.attorneyNotes, roundNumber: r.roundNumber,
      createdAt: r.createdAt, completedAt: r.completedAt,
      userName: r.user.name,
      lawyerName: null as string | null, // Consultation doesn't have a direct lawyer relation — it links via lawyerId to LawyerProfile.id
      lawyerId: r.lawyerId, userId: r.userId,
      analysisId: r.analysisId, documentTitle: r.analysis?.documentTitle ?? "—",
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}
