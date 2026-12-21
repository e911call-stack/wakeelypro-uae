import "server-only";
import { prisma } from "@/lib/db";
import type { DocStatus, DocumentType } from "@prisma/client";

/**
 * Admin document-management queries.
 */

export interface DocumentListFilters {
  search?: string;       // title | owner name
  status?: DocStatus | "ALL";
  type?: DocumentType | "ALL";
  page: number;
  pageSize: number;
}

export interface DocumentListItem {
  id: string;
  title: string;
  documentType: DocumentType;
  status: DocStatus;
  fileType: string;
  fileSize: number;
  createdAt: Date;
  ownerName: string;
  ownerEmail: string | null;
  analysisCount: number;
}

export interface DocumentListResult {
  documents: DocumentListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminDocuments(filters: DocumentListFilters): Promise<DocumentListResult> {
  const { search, status, type, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { user: { email: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status && status !== "ALL") where.status = status;
  if (type && type !== "ALL") where.documentType = type;

  const [rows, total] = await Promise.all([
    prisma.document.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, title: true, documentType: true, status: true,
        fileType: true, fileSize: true, createdAt: true,
        user: { select: { name: true, email: true } },
        _count: { select: { analyses: true } },
      },
    }),
    prisma.document.count({ where }),
  ]);

  const documents: DocumentListItem[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    documentType: r.documentType,
    status: r.status,
    fileType: r.fileType,
    fileSize: r.fileSize,
    createdAt: r.createdAt,
    ownerName: r.user.name,
    ownerEmail: r.user.email,
    analysisCount: r._count.analyses,
  }));

  return { documents, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export interface AdminDocumentDetail {
  id: string;
  title: string;
  documentType: DocumentType;
  status: DocStatus;
  fileType: string;
  fileSize: number;
  fileUrl: string;       // internal Vercel Blob pathname — NEVER expose publicly
  contentExcerpt: string | null;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  ownerName: string;
  ownerEmail: string | null;
  ownerPhone: string;
  analyses: {
    id: string;
    reviewStatus: string;
    confidenceScore: number;
    createdAt: Date;
    summary: string;
  }[];
}

export async function getAdminDocumentById(id: string): Promise<AdminDocumentDetail | null> {
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      user: { select: { name: true, email: true, phone: true } },
      analyses: {
        select: { id: true, reviewStatus: true, confidenceScore: true, createdAt: true, summary: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!doc) return null;
  return {
    ...doc,
    ownerName: doc.user.name,
    ownerEmail: doc.user.email,
    ownerPhone: doc.user.phone,
  };
}
