import "server-only";
import { prisma } from "@/lib/db";
import type { Role } from "@prisma/client";

/**
 * Admin user-management queries. All server-side, all real data.
 */

export interface UserListFilters {
  search?: string;       // name | email | phone (case-insensitive contains)
  role?: Role | "ALL";
  status?: "verified" | "unverified" | "suspended" | "ALL";
  page: number;
  pageSize: number;
}

export interface UserListItem {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  role: Role;
  isVerified: boolean;
  isSuspended: boolean;        // revokedAt != null
  createdAt: Date;
  // Aggregated counts for the admin to gauge activity
  analysisCount: number;
  documentCount: number;
  matterCount: number;
  paymentCount: number;
}

export interface UserListResult {
  users: UserListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminUsers(filters: UserListFilters): Promise<UserListResult> {
  const { search, role, status, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
    ];
  }
  if (role && role !== "ALL") where.role = role;
  if (status === "verified") where.isVerified = true;
  if (status === "unverified") where.isVerified = false;
  if (status === "suspended") where.revokedAt = { not: null };

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, name: true, email: true, phone: true, role: true,
        isVerified: true, revokedAt: true, createdAt: true,
        _count: { select: { analyses: true, documents: true, legalMatters: true, payments: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  const users: UserListItem[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    role: r.role,
    isVerified: r.isVerified,
    isSuspended: r.revokedAt !== null,
    createdAt: r.createdAt,
    analysisCount: r._count.analyses,
    documentCount: r._count.documents,
    matterCount: r._count.legalMatters,
    paymentCount: r._count.payments,
  }));

  return {
    users,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

/**
 * Full detail for a single user — everything the admin needs to inspect
 * their activity on the platform.
 */
export interface AdminUserDetail {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  role: Role;
  language: string;
  isVerified: boolean;
  sessionVersion: number;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  // Activity timeline
  matters: { id: string; title: string; status: string; createdAt: Date }[];
  analyses: { id: string; documentTitle: string; reviewStatus: string; createdAt: Date }[];
  documents: { id: string; title: string; documentType: string; status: string; createdAt: Date }[];
  payments: { id: string; amount: number; status: string; kind: string; createdAt: Date }[];
  leads: { id: string; status: string; createdAt: Date }[];
  consultations: { id: string; status: string; createdAt: Date }[];
  // If lawyer
  lawyerProfile: {
    id: string;
    barNumber: string;
    verified: boolean;
    isAvailable: boolean;
    rating: number;
    totalReviews: number;
    isFeatured: boolean;
  } | null;
}

export async function getAdminUserById(id: string): Promise<AdminUserDetail | null> {
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      lawyerProfile: {
        select: { id: true, barNumber: true, verified: true, isAvailable: true, rating: true, totalReviews: true, isFeatured: true },
      },
      legalMatters: { select: { id: true, title: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
      analyses: { select: { id: true, documentTitle: true, reviewStatus: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
      documents: { select: { id: true, title: true, documentType: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
      payments: { select: { id: true, amount: true, status: true, kind: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
      leads: { select: { id: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
      consultations: { select: { id: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
    },
  });
  if (!user) return null;
  return {
    ...user,
    language: user.language as string,
    matters: user.legalMatters,
    lawyerProfile: user.lawyerProfile,
  };
}
