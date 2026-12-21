import "server-only";
import { prisma } from "@/lib/db";

/**
 * Admin lawyer-management queries. Includes the verification queue
 * (lawyers with verified=false) and performance metrics.
 */

export interface LawyerListFilters {
  search?: string;       // name | barNumber
  status?: "pending" | "verified" | "suspended" | "ALL";
  city?: string;
  page: number;
  pageSize: number;
}

export interface LawyerListItem {
  id: string;                  // LawyerProfile.id
  userId: string;
  name: string;
  email: string | null;
  barNumber: string;
  specialties: string[];
  cities: string[];
  verified: boolean;
  isAvailable: boolean;
  isFeatured: boolean;
  rating: number;
  totalReviews: number;
  hourlyRate: number;
  yearsExperience: number;
  createdAt: Date;
  // Performance counts
  leadsCount: number;
  appointmentsCount: number;
  consultationsCount: number;
}

export interface LawyerListResult {
  lawyers: LawyerListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getAdminLawyers(filters: LawyerListFilters): Promise<LawyerListResult> {
  const { search, status, city, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;

  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { barNumber: { contains: search, mode: "insensitive" } },
      { user: { name: { contains: search, mode: "insensitive" } } },
      { user: { email: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (status === "pending") where.verified = false;
  if (status === "verified") where.verified = true;
  if (status === "suspended") where.user = { revokedAt: { not: null } };
  if (city) where.cities = { has: city };

  const [rows, total] = await Promise.all([
    prisma.lawyerProfile.findMany({
      where,
      skip,
      take: pageSize,
      orderBy: [{ verified: "asc" }, { createdAt: "desc" }],  // unverified first
      include: {
        user: { select: { name: true, email: true, revokedAt: true } },
        _count: { select: { leads: true, appointments: true } },
      },
    }),
    prisma.lawyerProfile.count({ where }),
  ]);

  const lawyers: LawyerListItem[] = rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    name: r.user.name,
    email: r.user.email,
    barNumber: r.barNumber,
    specialties: r.specialties,
    cities: r.cities,
    verified: r.verified,
    isAvailable: r.isAvailable,
    isFeatured: r.isFeatured,
    rating: r.rating,
    totalReviews: r.totalReviews,
    hourlyRate: r.hourlyRate,
    yearsExperience: r.yearsExperience,
    createdAt: r.createdAt,
    leadsCount: r._count.leads,
    appointmentsCount: r._count.appointments,
    consultationsCount: 0, // Consultation is not a direct relation on LawyerProfile — queried separately if needed
  }));

  return {
    lawyers,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

/**
 * Full detail for a single lawyer.
 */
export interface AdminLawyerDetail {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string;
  barNumber: string;
  bio: unknown;  // { ar, en }
  specialties: string[];
  cities: string[];
  hourlyRate: number;
  yearsExperience: number;
  successStories: number;
  languages: string[];
  verified: boolean;
  isAvailable: boolean;
  rating: number;
  totalReviews: number;
  avatarUrl: string | null;
  isFeatured: boolean;
  subscriptionTier: string | null;
  createdAt: Date;
  updatedAt: Date;
  // Performance
  recentLeads: { id: string; status: string; createdAt: Date }[];
  recentAppointments: { id: string; status: string; startAt: Date }[];
  recentConsultations: { id: string; status: string; createdAt: Date }[];
  recentReviews: { id: string; rating: number; comment: string | null; createdAt: Date }[];
}

export async function getAdminLawyerById(id: string): Promise<AdminLawyerDetail | null> {
  const lp = await prisma.lawyerProfile.findUnique({
    where: { id },
    include: {
      user: { select: { name: true, email: true, phone: true } },
      leads: { select: { id: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 20 },
      appointments: { select: { id: true, status: true, startAt: true }, orderBy: { startAt: "desc" }, take: 20 },
      reviews: { select: { id: true, rating: true, comment: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10 },
    },
  });
  if (!lp) return null;
  return {
    id: lp.id,
    userId: lp.userId,
    name: lp.user.name,
    email: lp.user.email,
    phone: lp.user.phone,
    barNumber: lp.barNumber,
    bio: lp.bio,
    specialties: lp.specialties,
    cities: lp.cities,
    hourlyRate: lp.hourlyRate,
    yearsExperience: lp.yearsExperience,
    successStories: lp.successStories,
    languages: lp.languages as string[],
    verified: lp.verified,
    isAvailable: lp.isAvailable,
    rating: lp.rating,
    totalReviews: lp.totalReviews,
    avatarUrl: lp.avatarUrl,
    isFeatured: lp.isFeatured,
    subscriptionTier: lp.subscriptionTier,
    createdAt: lp.createdAt,
    updatedAt: lp.updatedAt,
    recentLeads: lp.leads,
    recentAppointments: lp.appointments,
    recentConsultations: [], // Consultation is not a direct relation on LawyerProfile
    recentReviews: lp.reviews,
  };
}
