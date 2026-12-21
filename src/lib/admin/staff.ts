import "server-only";
import { prisma } from "@/lib/db";

export async function getAdminStaff() {
  const staff = await prisma.user.findMany({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true, name: true, email: true, phone: true,
      staffRole: true, isVerified: true, revokedAt: true, createdAt: true,
      _count: { select: { staffPermissions: true } },
    },
  });
  return staff;
}

export async function getAdminStaffById(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, name: true, email: true, phone: true,
      role: true, staffRole: true, isVerified: true,
      revokedAt: true, sessionVersion: true, createdAt: true, updatedAt: true,
      staffPermissions: { select: { id: true, permission: true, granted: true } },
    },
  });
  return user;
}
