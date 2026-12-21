// Regression tests for the December 2026 review fixes:
//  - login must not overwrite an existing user's name
//  - lawyers get their LawyerProfile id in the session
//  - unpaid bookings expire and free the lawyer's slot
//  - unverified lawyers cannot publish answers or be booked
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), update: vi.fn(), create: vi.fn() },
  lawyerProfile: { findUnique: vi.fn(), create: vi.fn() },
  appointment: { updateMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));
// The generated Prisma client is not needed here; only the error class is read.
vi.mock("@prisma/client", () => ({
  Prisma: { PrismaClientKnownRequestError: class extends Error {} },
}));

import { upsertUserFromEmail } from "@/lib/auth-user";
import { expireStaleUnpaidAppointments, unpaidExpiryMs } from "@/lib/appointment-expiry";

const baseUser = {
  id: "u1",
  name: "Real Name",
  role: "CITIZEN",
  phone: "+971590000000",
  email: "real@example.com",
  sessionVersion: 0,
  twoFactorEnabled: false,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("login does not overwrite the stored name", () => {
  it("keeps the existing name when no registration data is sent", async () => {
    prismaMock.user.findUnique.mockResolvedValue(baseUser);
    prismaMock.user.update.mockResolvedValue(baseUser);
    await upsertUserFromEmail({ email: "real@example.com" });
    const data = prismaMock.user.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("name");
    expect(data.isVerified).toBe(true);
  });

  it("updates the name when the user supplied one", async () => {
    prismaMock.user.findUnique.mockResolvedValue(baseUser);
    prismaMock.user.update.mockResolvedValue({ ...baseUser, name: "New Name" });
    await upsertUserFromEmail({
      email: "real@example.com",
      registrationData: { email: "real@example.com", name: " New Name ", role: "CITIZEN" },
    });
    expect(prismaMock.user.update.mock.calls[0][0].data.name).toBe("New Name");
  });
});

describe("lawyer session carries lawyerId", () => {
  it("adds the LawyerProfile id for a LAWYER", async () => {
    const lawyer = { ...baseUser, role: "LAWYER" };
    prismaMock.user.findUnique.mockResolvedValue(lawyer);
    prismaMock.user.update.mockResolvedValue(lawyer);
    prismaMock.lawyerProfile.findUnique.mockResolvedValue({ id: "lp1" });
    const session = await upsertUserFromEmail({ email: "real@example.com" });
    expect(session.lawyerId).toBe("lp1");
  });

  it("does not add lawyerId for a citizen", async () => {
    prismaMock.user.findUnique.mockResolvedValue(baseUser);
    prismaMock.user.update.mockResolvedValue(baseUser);
    const session = await upsertUserFromEmail({ email: "real@example.com" });
    expect(session.lawyerId).toBeUndefined();
    expect(prismaMock.lawyerProfile.findUnique).not.toHaveBeenCalled();
  });
});

describe("SUPER_ADMIN_EMAILS bootstrap elevation (auth-user)", () => {
  const saved = process.env.SUPER_ADMIN_EMAILS;
  afterEach(() => {
    if (saved === undefined) delete process.env.SUPER_ADMIN_EMAILS;
    else process.env.SUPER_ADMIN_EMAILS = saved;
  });

  it("promotes an existing CITIZEN to ADMIN + SUPER_ADMIN and bumps sessionVersion", async () => {
    process.env.SUPER_ADMIN_EMAILS = "owner@example.com";
    prismaMock.user.findUnique.mockResolvedValue({ ...baseUser, email: "owner@example.com" });
    prismaMock.user.update.mockResolvedValue({
      ...baseUser,
      email: "owner@example.com",
      role: "ADMIN",
      staffRole: "SUPER_ADMIN",
      sessionVersion: 1,
    });
    const session = await upsertUserFromEmail({ email: "Owner@Example.com" });
    const data = prismaMock.user.update.mock.calls[0][0].data;
    expect(data.role).toBe("ADMIN");
    expect(data.staffRole).toBe("SUPER_ADMIN");
    expect(data.sessionVersion).toEqual({ increment: 1 });
    expect(session.role).toBe("ADMIN");
  });

  it("does not rewrite the row when the account is already SUPER_ADMIN", async () => {
    process.env.SUPER_ADMIN_EMAILS = "owner@example.com";
    const superAdmin = { ...baseUser, email: "owner@example.com", role: "ADMIN", staffRole: "SUPER_ADMIN" };
    prismaMock.user.findUnique.mockResolvedValue(superAdmin);
    prismaMock.user.update.mockResolvedValue(superAdmin);
    await upsertUserFromEmail({ email: "owner@example.com" });
    const data = prismaMock.user.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("role");
    expect(data).not.toHaveProperty("staffRole");
    expect(data).not.toHaveProperty("sessionVersion");
  });

  it("never elevates when the env var is unset", async () => {
    delete process.env.SUPER_ADMIN_EMAILS;
    prismaMock.user.findUnique.mockResolvedValue(baseUser);
    prismaMock.user.update.mockResolvedValue(baseUser);
    await upsertUserFromEmail({ email: "real@example.com" });
    const data = prismaMock.user.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("role");
    expect(data).not.toHaveProperty("staffRole");
  });

  it("elevates a plain ADMIN (staffRole unset) to SUPER_ADMIN via ADMIN_SEED_EMAIL with SUPER_ADMIN_EMAILS unset", async () => {
    // Zero-config recovery for the seeded admin: ADMIN_SEED_EMAIL is already
    // required for the admin to log in, so no new env var should be needed.
    delete process.env.SUPER_ADMIN_EMAILS;
    const savedSeed = process.env.ADMIN_SEED_EMAIL;
    process.env.ADMIN_SEED_EMAIL = "WakeelyPro@Gmail.com"; // mixed case on purpose
    try {
      const seededAdmin = { ...baseUser, email: "wakeelypro@gmail.com", role: "ADMIN", staffRole: null };
      prismaMock.user.findUnique.mockResolvedValue(seededAdmin);
      prismaMock.user.update.mockResolvedValue({ ...seededAdmin, staffRole: "SUPER_ADMIN", sessionVersion: 1 });
      const session = await upsertUserFromEmail({ email: "wakeelypro@gmail.com" });
      const data = prismaMock.user.update.mock.calls[0][0].data;
      expect(data.role).toBe("ADMIN");
      expect(data.staffRole).toBe("SUPER_ADMIN");
      expect(data.sessionVersion).toEqual({ increment: 1 });
      expect(session.role).toBe("ADMIN");
    } finally {
      if (savedSeed === undefined) delete process.env.ADMIN_SEED_EMAIL;
      else process.env.ADMIN_SEED_EMAIL = savedSeed;
    }
  });

  it("elevates the owner-declared repo bootstrap email (hamad@kafeely.com) from CITIZEN with zero env vars", async () => {
    // Exact production scenario reported by the owner on 2026-12-15: logging
    // in as hamad@kafeely.com landed on the citizen dashboard. The repo list
    // must promote it with no env var set at all.
    delete process.env.SUPER_ADMIN_EMAILS;
    const savedSeed = process.env.ADMIN_SEED_EMAIL;
    delete process.env.ADMIN_SEED_EMAIL;
    try {
      const citizen = { ...baseUser, id: "u3", email: "hamad@kafeely.com", role: "CITIZEN" };
      prismaMock.user.findUnique.mockResolvedValue(citizen);
      prismaMock.user.update.mockResolvedValue({ ...citizen, role: "ADMIN", staffRole: "SUPER_ADMIN", sessionVersion: 1 });
      const session = await upsertUserFromEmail({ email: "Hamad@Kafeely.com" });
      const data = prismaMock.user.update.mock.calls[0][0].data;
      expect(data.role).toBe("ADMIN");
      expect(data.staffRole).toBe("SUPER_ADMIN");
      expect(data.sessionVersion).toEqual({ increment: 1 });
      expect(session.role).toBe("ADMIN");
    } finally {
      if (savedSeed === undefined) delete process.env.ADMIN_SEED_EMAIL;
      else process.env.ADMIN_SEED_EMAIL = savedSeed;
    }
  });

  it("creates a brand-new Super Admin for the repo bootstrap email when the account is unknown", async () => {
    delete process.env.SUPER_ADMIN_EMAILS;
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({
      ...baseUser,
      id: "u4",
      email: "hamad@kafeely.com",
      role: "ADMIN",
      staffRole: "SUPER_ADMIN",
    });
    const session = await upsertUserFromEmail({ email: "hamad@kafeely.com" });
    const data = prismaMock.user.create.mock.calls[0][0].data;
    expect(data.role).toBe("ADMIN");
    expect(data.staffRole).toBe("SUPER_ADMIN");
    expect(session.role).toBe("ADMIN");
  });

  it("creates a brand-new Super Admin when the configured email is unknown", async () => {
    process.env.SUPER_ADMIN_EMAILS = "owner@example.com, second@example.com";
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({
      ...baseUser,
      id: "u2",
      email: "owner@example.com",
      role: "ADMIN",
      staffRole: "SUPER_ADMIN",
    });
    const session = await upsertUserFromEmail({ email: "owner@example.com" });
    const data = prismaMock.user.create.mock.calls[0][0].data;
    expect(data.role).toBe("ADMIN");
    expect(data.staffRole).toBe("SUPER_ADMIN");
    expect(session.role).toBe("ADMIN");
  });
});

describe("admin login lands on /admin (login page guard)", () => {
  const read = (p: string) => readFileSync(path.resolve(process.cwd(), p), "utf-8");
  it("prioritises the /admin target over any ?redirect= for ADMIN users", () => {
    // Regression guard: the old `router.push(redirectTo ?? target)` let a
    // stale ?redirect=/dashboard dump an ADMIN on the citizen dashboard.
    const s = read("src/app/auth/login/page.tsx");
    expect(s).toContain('router.push(data.user.role === "ADMIN" ? target : redirectTo ?? target)');
  });
});

describe("unpaid booking expiry", () => {
  const saved = process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS;
  afterEach(() => {
    if (saved === undefined) delete process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS;
    else process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS = saved;
  });

  it("defaults to 24 hours and honours the env override", () => {
    delete process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS;
    expect(unpaidExpiryMs()).toBe(24 * 3600 * 1000);
    process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS = "2";
    expect(unpaidExpiryMs()).toBe(2 * 3600 * 1000);
    process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS = "garbage";
    expect(unpaidExpiryMs()).toBe(24 * 3600 * 1000);
  });

  it("only cancels old PENDING_PAYMENT bookings, scoped to the lawyer when given", async () => {
    prismaMock.appointment.updateMany.mockResolvedValue({ count: 3 });
    const n = await expireStaleUnpaidAppointments("lp1");
    expect(n).toBe(3);
    const arg = prismaMock.appointment.updateMany.mock.calls[0][0];
    expect(arg.where.status).toBe("PENDING_PAYMENT");
    expect(arg.where.lawyerProfileId).toBe("lp1");
    expect(arg.where.createdAt.lt).toBeInstanceOf(Date);
    expect(arg.data.status).toBe("CANCELLED");
  });
});

describe("verified-lawyer checks are present", () => {
  const read = (p: string) => readFileSync(path.resolve(process.cwd(), p), "utf-8");
  it("answer route rejects unverified lawyers", () => {
    const s = read("src/app/api/attorney/questions/[id]/answer/route.ts");
    expect(s).toContain("lawyer_not_verified");
  });
  it("booking and reserve routes reject unverified lawyers", () => {
    expect(read("src/app/api/appointments/route.ts")).toContain("lawyer_not_verified");
    expect(read("src/app/api/appointments/reserve/route.ts")).toContain("lawyer_not_verified");
  });
});

describe("overlap rule SQL", () => {
  const read = (p: string) => readFileSync(path.resolve(process.cwd(), p), "utf-8");
  const files = [
    "prisma/migrations/20261221000000_baseline_uae/migration.sql",
    "prisma/setup.sql",
    "src/lib/pgvector-setup-sql.ts",
  ];
  it.each(files)("%s uses the real columns, tsrange, and never drops the rule", (f) => {
    // Ignore comment lines so explanatory notes can mention tstzrange.
    const s = read(f)
      .split("\n")
      .filter((l) => !l.trim().startsWith("--") && !l.trim().startsWith("//"))
      .join("\n");
    expect(s).toContain('tsrange("startAt", "endAt")');
    expect(s).toContain('"lawyerProfileId" WITH =');
    expect(s).toContain("'PENDING_PAYMENT'");
    expect(s).not.toMatch(/tstzrange/);
    expect(s).not.toMatch(/DROP CONSTRAINT IF EXISTS "no_overlapping_appointments"/);
  });
});
