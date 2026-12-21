// tests/cleanup-route.test.ts
// F3 regression tests: /api/admin/cleanup must answer Vercel Cron's **GET**
// with a CRON_SECRET-bearer-authenticated cleanup (the old route was
// POST-only → the nightly cron got 405 and retention never ran), refuse to
// run the cron path when CRON_SECRET is unset, and compare the bearer
// timing-safely.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const prismaMock = vi.hoisted(() => ({
  notification: { deleteMany: vi.fn() },
  appointment: { updateMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: prismaMock }));

vi.mock("@/lib/email-otp", () => ({
  cleanupExpiredOtpChallenges: vi.fn(async () => 3),
}));

vi.mock("@/lib/session-server", () => ({
  requireFreshRole: vi.fn(async () => {
    throw new Error("NEXT_REDIRECT:/auth/login");
  }),
}));

import { GET, POST } from "@/app/api/admin/cleanup/route";
import { NextRequest } from "next/server";

const SECRET = "cron-secret-value-for-tests-0123456789";
const savedEnv = { ...process.env };

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  prismaMock.notification.deleteMany.mockResolvedValue({ count: 5 });
  prismaMock.appointment.updateMany.mockResolvedValue({ count: 2 });
});

afterEach(() => {
  process.env = { ...savedEnv };
});

function req(method: "GET" | "POST", bearer?: string) {
  return new NextRequest("http://localhost:3000/api/admin/cleanup", {
    method,
    headers: bearer !== undefined ? { authorization: `Bearer ${bearer}` } : {},
  });
}

describe("GET /api/admin/cleanup (F3 cron path)", () => {
  it("runs with the correct bearer and returns deletion counts", async () => {
    const res = await GET(req("GET", SECRET));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.deleted.otpChallenges).toBe(3);
    expect(json.deleted.notifications).toBe(5);
    expect(json.expired.unpaidAppointments).toBe(2);
  });

  it("401 without a bearer", async () => {
    const res = await GET(req("GET"));
    expect(res.status).toBe(401);
  });

  it("401 with a wrong bearer", async () => {
    const res = await GET(req("GET", "not-the-secret"));
    expect(res.status).toBe(401);
    expect(prismaMock.notification.deleteMany).not.toHaveBeenCalled();
  });

  it("403 (refuses) when CRON_SECRET is unset — no public trigger", async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(req("GET", "anything"));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toBe("cron_secret_unset");
    expect(prismaMock.notification.deleteMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/cleanup (admin UI path)", () => {
  it("runs with the correct bearer (back-compat)", async () => {
    const res = await POST(req("POST", SECRET));
    expect(res.status).toBe(200);
  });

  it("401 without bearer and without an admin session", async () => {
    const res = await POST(req("POST"));
    expect(res.status).toBe(401);
  });
});
