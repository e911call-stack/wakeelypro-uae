/**
 * Seed e2e test data: fixed-ID users (ADMIN, LAWYER, CITIZEN),
 * a verified LawyerProfile with availability for Sun–Thu 09:00–17:00.
 *
 * Idempotent — uses upsert so it can be run repeatedly.
 */
import { PrismaClient } from "@prisma/client";

const directUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
const prisma = new PrismaClient({ datasources: { db: { url: directUrl } } });

const E2E_ADMIN_ID = "e2e-admin-user";
const E2E_LAWYER_USER_ID = "e2e-lawyer-user";
const E2E_CITIZEN_ID = "e2e-citizen-user";
const E2E_CITIZEN2_ID = "e2e-citizen2-user";
const E2E_LAWYER_PROFILE_ID = "e2e-lawyer-profile";

async function main() {
  console.log("[seed-e2e] Cleaning up stale e2e appointments…");
  // Delete all appointments for the e2e lawyer (from previous failed runs)
  const staleAppointments = await prisma.appointment.findMany({
    where: { lawyerProfileId: E2E_LAWYER_PROFILE_ID },
    select: { id: true },
  });
  const ids = staleAppointments.map((a) => a.id);
  if (ids.length > 0) {
    // Nullify paymentId FK on appointments first, then delete payments and appointments
    for (const id of ids) {
      const a = await prisma.appointment.findUnique({ where: { id }, select: { paymentId: true } });
      if (a?.paymentId) {
        await prisma.payment.delete({ where: { id: a.paymentId } });
      }
    }
    await prisma.appointment.deleteMany({ where: { id: { in: ids } } });
  }
  console.log(`[seed-e2e] Removed ${ids.length} stale appointment(s).`);

  console.log("[seed-e2e] Upserting admin user…");
  await prisma.user.upsert({
    where: { id: E2E_ADMIN_ID },
    // FINANCE staffRole grants payments:verify / payments:refund — verify-
    // payment routes require the granular permission, not just ADMIN.
    update: { staffRole: "FINANCE" },
    create: {
      id: E2E_ADMIN_ID,
      phone: "+971500000001",
      email: "admin@e2e.haqqi.local",
      name: "E2E Admin",
      role: "ADMIN",
      staffRole: "FINANCE",
      language: "ar",
      isVerified: true,
    },
  });

  console.log("[seed-e2e] Upserting lawyer user…");
  await prisma.user.upsert({
    where: { id: E2E_LAWYER_USER_ID },
    update: {},
    create: {
      id: E2E_LAWYER_USER_ID,
      phone: "+971500000002",
      email: "lawyer@e2e.haqqi.local",
      name: "E2E Lawyer",
      role: "LAWYER",
      language: "ar",
      isVerified: true,
    },
  });

  console.log("[seed-e2e] Upserting lawyer profile…");
  await prisma.lawyerProfile.upsert({
    where: { id: E2E_LAWYER_PROFILE_ID },
    update: {},
    create: {
      id: E2E_LAWYER_PROFILE_ID,
      userId: E2E_LAWYER_USER_ID,
      barNumber: "E2E-BAR-001",
      bio: JSON.stringify({ ar: "محامٍ تجريبي", en: "E2E test lawyer" }),
      specialties: ["labor", "rental"],
      cities: ["Dubai"],
      hourlyRate: 50,
      yearsExperience: 5,
      successStories: 10,
      languages: ["ar", "en"],
      verified: true,
      isAvailable: true,
      rating: 4.5,
      totalReviews: 20,
    },
  });

  console.log("[seed-e2e] Upserting weekly availability (Sun–Thu 09:00–17:00)…");
  for (let dayOfWeek = 0; dayOfWeek <= 4; dayOfWeek++) {
    const id = `e2e-avail-${dayOfWeek}`;
    const existing = await prisma.lawyerAvailability.findUnique({ where: { id } });
    if (!existing) {
      await prisma.lawyerAvailability.create({
        data: {
          id,
          lawyerProfileId: E2E_LAWYER_PROFILE_ID,
          dayOfWeek,
          startMinutes: 540,
          endMinutes: 1020,
          isActive: true,
        },
      });
    }
  }

  console.log("[seed-e2e] Upserting citizen user…");
  await prisma.user.upsert({
    where: { id: E2E_CITIZEN_ID },
    update: {},
    create: {
      id: E2E_CITIZEN_ID,
      phone: "+971500000003",
      email: "citizen@e2e.haqqi.local",
      name: "E2E Citizen",
      role: "CITIZEN",
      language: "ar",
      isVerified: true,
    },
  });

  console.log("[seed-e2e] Upserting second citizen user…");
  await prisma.user.upsert({
    where: { id: E2E_CITIZEN2_ID },
    update: {},
    create: {
      id: E2E_CITIZEN2_ID,
      phone: "+971500000004",
      email: "citizen2@e2e.haqqi.local",
      name: "E2E Citizen 2",
      role: "CITIZEN",
      language: "ar",
      isVerified: true,
    },
  });

  console.log("[seed-e2e] Done.");
}

main()
  .catch((e) => {
    console.error("[seed-e2e] Failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
