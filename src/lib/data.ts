import "server-only";

import {prisma} from "./db";
import {mockAnalyses, mockLawyers, mockDocuments, mockLeads} from "./mock-data";
import type {Analysis, Consultation, Document, DocumentType, DocStatus, LawyerProfile, Lead, LawyerScore, ReviewStatus, LeadStatus, ConsultationStatus, Plan} from "./types";

/**
 * Data access layer. Falls back to in-memory mock data when DATABASE_URL is
 * not configured (e.g. local dev without a Neon branch). Otherwise uses
 * Prisma directly — Vercel serverless can reach Neon Postgres over TCP via
 * the pooled connection string, so there is no need for a REST shim.
 *
 * SAFETY: mock fixtures (invented lawyers, analyses, leads) are for local
 * demos ONLY. In production a missing DATABASE_URL must show "nothing here"
 * — never a fabricated lawyer profile or a fake "inquiry sent" success.
 */

const useDatabase = Boolean(process.env.DATABASE_URL);
const mockAllowed = !useDatabase && process.env.NODE_ENV !== "production";

export async function getAnalyses(userId: string): Promise<Analysis[]> {
  if (!useDatabase) return mockAllowed ? mockAnalyses.filter((a) => a.userId === userId) : [];
  const rows = await prisma.analysis.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(rowToAnalysis);
}

export async function getAnalysisById(id: string): Promise<Analysis | null> {
  if (!useDatabase) return mockAllowed ? (mockAnalyses.find((a) => a.id === id) ?? null) : null;
  const row = await prisma.analysis.findUnique({ where: { id } });
  return row ? rowToAnalysis(row) : null;
}

export async function getDocuments(userId: string): Promise<Document[]> {
  if (!useDatabase) return mockAllowed ? mockDocuments.filter((d) => d.userId === userId) : [];
  const rows = await prisma.document.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    fileUrl: r.fileUrl,
    fileType: r.fileType as "pdf" | "image",
    fileSize: r.fileSize,
    title: r.title,
    documentType: r.documentType as DocumentType,
    status: r.status as DocStatus,
    contentExcerpt: r.contentExcerpt ?? "",
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getLawyers(opts?: {
  specialty?: string;
  city?: string;
  verifiedOnly?: boolean;
}): Promise<LawyerProfile[]> {
  if (!useDatabase) {
    if (!mockAllowed) return [];
    let list = mockLawyers;
    if (opts?.specialty) list = list.filter((l) => l.specialties.includes(opts.specialty!));
    if (opts?.city) list = list.filter((l) => l.cities.includes(opts.city!));
    if (opts?.verifiedOnly) list = list.filter((l) => l.verified);
    return list;
  }
  const rows = await prisma.lawyerProfile.findMany({
    where: {
      ...(opts?.verifiedOnly ? { verified: true } : {}),
      ...(opts?.specialty ? { specialties: { has: opts.specialty } } : {}),
      ...(opts?.city ? { cities: { has: opts.city } } : {}),
    },
    // Neutral directory order (see src/lib/directory.ts): alphabetical, never by rating.
    orderBy: [{ user: { name: "asc" } }, { barNumber: "asc" }],
    include: { user: true },
  });
  return rows.map(mapLawyerRow);
}

export async function getLawyerById(id: string): Promise<LawyerProfile | null> {
  if (!useDatabase) return mockAllowed ? (mockLawyers.find((l) => l.id === id) ?? null) : null;
  const row = await prisma.lawyerProfile.findUnique({ where: { id }, include: { user: true } });
  // Not in the real database => not a lawyer. Never fall back to a mock profile
  // (that used to make /lawyers/l1 show an invented "Attorney ABDC").
  if (!row) return null;
  return mapLawyerRow(row);
}

export async function getLeadsForUser(userId: string): Promise<Lead[]> {
  if (!useDatabase) return mockAllowed ? mockLeads.filter((l) => l.userId === userId) : [];
  const rows = await prisma.lead.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    userName: r.user.name,
    lawyerId: r.lawyerId,
    analysisId: r.analysisId ?? undefined,
    documentType: r.documentType as DocumentType,
    message: r.message,
    feeOffered: r.feeOffered ?? undefined,
    status: r.status as LeadStatus,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function getLeadsForLawyer(lawyerId: string): Promise<Lead[]> {
  if (!useDatabase) return mockAllowed ? mockLeads.filter((l) => l.lawyerId === lawyerId) : [];
  const rows = await prisma.lead.findMany({
    where: { lawyerId },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    userName: r.user.name,
    lawyerId: r.lawyerId,
    analysisId: r.analysisId ?? undefined,
    documentType: r.documentType as DocumentType,
    message: r.message,
    feeOffered: r.feeOffered ?? undefined,
    status: r.status as LeadStatus,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createLead(data: Omit<Lead, "id" | "createdAt" | "status">): Promise<Lead> {
  if (!useDatabase) {
    // Never pretend an inquiry was sent when nothing is stored.
    if (!mockAllowed) throw new Error("database_unavailable");
    const lead: Lead = {
      ...data,
      id: `ld_${Date.now()}`,
      status: "PENDING",
      createdAt: new Date().toISOString(),
    };
    mockLeads.unshift(lead);
    return lead;
  }
  const created = await prisma.lead.create({
    data: {
      userId: data.userId,
      lawyerId: data.lawyerId,
      analysisId: data.analysisId,
      documentType: data.documentType,
      message: data.message,
      feeOffered: data.feeOffered,
      status: "PENDING",
    },
  });
  return {
    id: created.id,
    userId: created.userId,
    userName: data.userName,
    lawyerId: created.lawyerId,
    analysisId: created.analysisId ?? undefined,
    documentType: created.documentType as DocumentType,
    message: created.message,
    feeOffered: created.feeOffered ?? undefined,
    status: created.status as LeadStatus,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function getPendingAnalysesForReview(): Promise<Analysis[]> {
  if (!useDatabase) return mockAllowed ? mockAnalyses.filter((a) => a.reviewStatus === "PENDING") : [];
  const rows = await prisma.analysis.findMany({
    where: { reviewStatus: "PENDING" },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(rowToAnalysis);
}

export async function updateAnalysisReview(
  id: string,
  status: "APPROVED" | "REJECTED" | "FLAGGED",
  reviewerId?: string,
  notes?: string,
): Promise<Analysis | null> {
  if (!useDatabase) {
    if (!mockAllowed) return null;
    const a = mockAnalyses.find((x) => x.id === id);
    if (a) {
      a.reviewStatus = status;
      a.reviewedBy = reviewerId;
      a.reviewNotes = notes;
    }
    return a ?? null;
  }
  const updated = await prisma.analysis.update({
    where: { id },
    data: { reviewStatus: status, reviewedById: reviewerId, reviewNotes: notes, reviewedAt: new Date() },
  });
  return rowToAnalysis(updated);
}

// ----- Consultation functions -----

export async function createConsultation(data: {
  analysisId: string;
  userId: string;
  question?: string;
  roundNumber?: number;
  paymentId?: string;
}): Promise<Consultation | null> {
  if (!useDatabase) return null;
  try {
    const created = await prisma.consultation.create({
      data: {
        analysisId: data.analysisId,
        userId: data.userId,
        question: data.question,
        roundNumber: data.roundNumber ?? 1,
        paymentId: data.paymentId,
        status: "REQUESTED",
      },
    });
    return rowToConsultation(created);
  } catch (e) {
    console.error("[data] createConsultation error:", e);
    return null;
  }
}

export async function getConsultationById(id: string): Promise<Consultation | null> {
  if (!useDatabase) return null;
  try {
    const row = await prisma.consultation.findUnique({ where: { id } });
    return row ? rowToConsultation(row) : null;
  } catch {
    return null;
  }
}

export async function getConsultationsByAnalysis(analysisId: string): Promise<Consultation[]> {
  if (!useDatabase) return [];
  try {
    const rows = await prisma.consultation.findMany({
      where: { analysisId },
      orderBy: { roundNumber: "asc" },
    });
    return rows.map(rowToConsultation);
  } catch {
    return [];
  }
}

export async function getPendingConsultations(): Promise<Consultation[]> {
  if (!useDatabase) return [];
  try {
    const rows = await prisma.consultation.findMany({
      where: { status: "REQUESTED" },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(rowToConsultation);
  } catch {
    return [];
  }
}

export async function getUnassignedConsultations(): Promise<Consultation[]> {
  if (!useDatabase) return [];
  try {
    const rows = await prisma.consultation.findMany({
      where: { status: "PAID", lawyerId: null },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(rowToConsultation);
  } catch {
    return [];
  }
}

export async function getConsultationsForLawyer(lawyerId: string): Promise<Consultation[]> {
  if (!useDatabase) return [];
  try {
    const rows = await prisma.consultation.findMany({
      where: { lawyerId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(rowToConsultation);
  } catch {
    return [];
  }
}

export async function updateConsultationStatus(
  id: string,
  status: ConsultationStatus,
  extra?: { lawyerId?: string; attorneyNotes?: string },
): Promise<Consultation | null> {
  if (!useDatabase) return null;
  try {
    const data: Record<string, unknown> = { status };
    if (extra?.lawyerId) data.lawyerId = extra.lawyerId;
    if (extra?.attorneyNotes !== undefined) data.attorneyNotes = extra.attorneyNotes;
    if (status === "COMPLETED") data.completedAt = new Date();
    const updated = await prisma.consultation.update({ where: { id }, data });
    return rowToConsultation(updated);
  } catch {
    return null;
  }
}

export async function verifyPayment(paymentRef: string, consultationId: string): Promise<boolean> {
  if (!useDatabase) return false;
  try {
    // Wrap payment + consultation updates in a transaction. Previously these
    // were two separate writes — if the Payment update succeeded but the
    // Consultation update failed, the payment was marked PAID for a
    // consultation that was still REQUESTED (money collected, service not delivered).
    await prisma.$transaction([
      prisma.payment.update({
        where: { paymentRef },
        data: { status: "PAID" },
      }),
      prisma.consultation.update({
        where: { id: consultationId },
        data: { status: "PAID" },
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

function rowToConsultation(row: {
  id: string;
  analysisId: string;
  userId: string;
  lawyerId: string | null;
  status: string;
  question: string | null;
  attorneyNotes: string | null;
  roundNumber: number;
  paymentId: string | null;
  createdAt: Date;
  completedAt: Date | null;
}): Consultation {
  return {
    id: row.id,
    analysisId: row.analysisId,
    userId: row.userId,
    lawyerId: row.lawyerId ?? undefined,
    status: row.status as ConsultationStatus,
    question: row.question ?? undefined,
    attorneyNotes: row.attorneyNotes ?? undefined,
    roundNumber: row.roundNumber,
    paymentId: row.paymentId ?? undefined,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString(),
  };
}

// ----- End consultation functions -----

function rowToAnalysis(row: {
  id: string;
  documentId: string;
  userId: string;
  plan: string;
  documentType: string;
  documentTitle: string;
  summary: string;
  rights: unknown;
  obligations: unknown;
  risks: unknown;
  lawyerScore: string;
  lawyerReason: string;
  nextSteps: unknown;
  sources: unknown;
  confidenceScore: number;
  reviewStatus: string;
  reviewedById: string | null;
  reviewNotes: string | null;
  createdAt: Date;
}): Analysis {
  return {
    id: row.id,
    documentId: row.documentId,
    userId: row.userId,
    plan: row.plan as Plan,
    documentType: row.documentType as DocumentType,
    documentTitle: row.documentTitle,
    summary: row.summary,
    rights: (Array.isArray(row.rights) ? row.rights : []) as string[],
    obligations: (Array.isArray(row.obligations) ? row.obligations : []) as string[],
    risks: (Array.isArray(row.risks) ? row.risks : []) as Analysis["risks"],
    lawyerScore: row.lawyerScore as LawyerScore,
    lawyerReason: row.lawyerReason,
    nextSteps: (Array.isArray(row.nextSteps) ? row.nextSteps : []) as Analysis["nextSteps"],
    sources: (Array.isArray(row.sources) ? row.sources : []) as Analysis["sources"],
    confidenceScore: row.confidenceScore,
    reviewStatus: row.reviewStatus as ReviewStatus,
    reviewedBy: row.reviewedById ?? undefined,
    reviewNotes: row.reviewNotes ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapLawyerRow(row: { id: string; userId: string; barNumber: string; bio: unknown; specialties: unknown; cities: unknown; hourlyRate: number; yearsExperience: number; successStories: number; languages: unknown; verified: boolean; isAvailable: boolean; rating: number; totalReviews: number; avatarUrl: string | null; isFeatured: boolean; subscriptionTier: string | null; user: { name: string; phone: string } }): LawyerProfile {
  const bio = (typeof row.bio === "object" && row.bio !== null && "ar" in row.bio)
    ? row.bio as { ar: string; en: string }
    : { ar: "", en: "" };
  return {
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    avatar: row.avatarUrl ?? "/favicon.svg",
    specialties: Array.isArray(row.specialties) ? row.specialties : [],
    cities: Array.isArray(row.cities) ? row.cities : [],
    hourlyRate: row.hourlyRate,
    bio,
    verified: row.verified,
    rating: row.rating,
    totalReviews: row.totalReviews,
    barNumber: row.barNumber,
    isAvailable: row.isAvailable,
    languages: Array.isArray(row.languages) ? row.languages : ["ar" as const],
    yearsExperience: row.yearsExperience,
    successStories: row.successStories,
  };
}
