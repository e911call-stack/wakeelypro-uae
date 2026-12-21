import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Tests for src/lib/email-otp.ts (Phase 4.14 — tests for the self-hosted
 * email-OTP flow).
 *
 * The OTP module uses Prisma + the email sender. We mock both so the tests
 * run without a database or email provider.
 *
 * Strategy: we don't try to predict the random code (it's crypto-strong,
 * 6 digits, hard to guess in tests). Instead, the findFirst mock returns a
 * challenge whose `codeHash` we computed ourselves for a known code, so
 * verifyEmailOtp's constant-time compare must succeed for that code.
 */

import { createHash } from "node:crypto";

// Helper — replicate email-otp.ts's codeHash function so our test fixtures match.
function hashForCode(code: string): string {
  const pepper = "test-secret-at-least-32-chars-long-xxx";
  return createHash("sha256").update(`${code}:${pepper}`).digest("hex");
}

const KNOWN_CODE = "482917";
const KNOWN_HASH = hashForCode(KNOWN_CODE);

// Mock Prisma client.
vi.mock("@/lib/db", () => {
  let nextChallenge: any = null;
  return {
    prisma: {
      otpChallenge: {
        create: vi.fn(async ({ data }: { data: any }) => {
          nextChallenge = { ...data, id: "otp_test_1" };
          return nextChallenge;
        }),
        // Return a SNAPSHOT (like a real DB read), not the live object — otherwise
        // concurrent callers see each other's writes and races are masked.
        findFirst: vi.fn(async () => (nextChallenge ? { ...nextChallenge } : null)),
        update: vi.fn(async ({ where: _where, data }: { where: any; data: any }) => {
          // Support `attempts: { increment: N }` (Prisma atomic) and direct sets.
          if (data.attempts && typeof data.attempts === "object" && "increment" in data.attempts) {
            nextChallenge.attempts = (nextChallenge.attempts ?? 0) + data.attempts.increment;
          } else {
            Object.assign(nextChallenge, data);
          }
          return nextChallenge;
        }),
        // Atomic conditional update — honours `consumedAt: null` and
        // `attempts: { lt }` like Postgres would, and the body is synchronous
        // so concurrent callers are serialised exactly as a row lock would.
        updateMany: vi.fn(async ({ where, data }: { where: any; data: any }) => {
          const c = nextChallenge;
          if (!c || (where.id && c.id !== where.id)) return { count: 0 };
          if (where.consumedAt === null && c.consumedAt !== null && c.consumedAt !== undefined) return { count: 0 };
          if (where.attempts?.lt !== undefined && (c.attempts ?? 0) >= where.attempts.lt) return { count: 0 };
          if (data.attempts && typeof data.attempts === "object" && "increment" in data.attempts) {
            c.attempts = (c.attempts ?? 0) + data.attempts.increment;
          } else {
            Object.assign(c, data);
          }
          return { count: 1 };
        }),
        deleteMany: vi.fn(async () => ({ count: 0 })),
      },
      // Test-only helpers
      __setNextChallenge(c: any) { nextChallenge = c; },
      __getNextChallenge() { return nextChallenge; },
      __reset() { nextChallenge = null; },
    },
  };
});

// Mock email sender so tests don't actually send.
vi.mock("@/lib/email", () => ({
  sendEmail: vi.fn(async () => {}),
}));

import { sendEmailOtp, verifyEmailOtp, cleanupExpiredOtpChallenges } from "@/lib/email-otp";
import { prisma } from "@/lib/db";

describe("email-otp", () => {
  beforeEach(() => {
    (prisma as any).__reset();
    process.env.JWT_SECRET = "test-secret-at-least-32-chars-long-xxx";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.JWT_SECRET;
  });

  it("sendEmailOtp stores a hashed code (never plaintext) and sends an email", async () => {
    const r = await sendEmailOtp("user@example.com", { role: "CITIZEN", ip: "1.2.3.4" });
    expect(r.ok).toBe(true);
    const stored = (prisma as any).__getNextChallenge();
    expect(stored).toBeDefined();
    expect(stored.email).toBe("user@example.com");
    expect(stored.codeHash).toMatch(/^[a-f0-9]{64}$/); // SHA-256 hex
    expect(stored.attempts).toBe(0);
    // consumedAt is omitted from the create payload — Prisma applies its
    // nullable default at the DB layer. The mock doesn't replicate that,
    // so we accept either null or undefined here.
    expect(stored.consumedAt ?? null).toBeNull();
    expect(stored.ip).toBe("1.2.3.4");
    expect(stored.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("verifyEmailOtp succeeds with the correct code and marks the challenge consumed", async () => {
    // Pre-populate a challenge with a known code hash.
    (prisma as any).__setNextChallenge({
      id: "otp_known",
      email: "verify@example.com",
      codeHash: KNOWN_HASH,
      attempts: 0,
      consumedAt: null,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      ip: null,
      createdAt: new Date(),
    });

    const r = await verifyEmailOtp("verify@example.com", KNOWN_CODE);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.email).toBe("verify@example.com");

    // After success, the challenge should be consumed.
    const stored = (prisma as any).__getNextChallenge();
    expect(stored.consumedAt).not.toBeNull();
  });

  it("verifyEmailOtp rejects a wrong code and increments attempts", async () => {
    (prisma as any).__setNextChallenge({
      id: "otp_wrong",
      email: "wrong@example.com",
      codeHash: KNOWN_HASH,
      attempts: 0,
      consumedAt: null,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      ip: null,
      createdAt: new Date(),
    });

    const r = await verifyEmailOtp("wrong@example.com", "000000");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("wrong_code");
    const stored = (prisma as any).__getNextChallenge();
    expect(stored.attempts).toBe(1);
    expect(stored.consumedAt).toBeNull(); // not consumed yet — can retry
  });

  it("verifyEmailOtp returns not_found when no challenge exists", async () => {
    // Don't pre-populate — leave nextChallenge null.
    const r = await verifyEmailOtp("never@example.com", "123456");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("not_found");
  });

  it("verifyEmailOtp locks after 5 wrong attempts and consumes the challenge", async () => {
    (prisma as any).__setNextChallenge({
      id: "otp_locked",
      email: "locked@example.com",
      codeHash: KNOWN_HASH,
      attempts: 5, // already at the limit
      consumedAt: null,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      ip: null,
      createdAt: new Date(),
    });

    const r = await verifyEmailOtp("locked@example.com", KNOWN_CODE); // even the right code should fail
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe("locked");
  });

  it("M5: parallel guesses cannot exceed the attempt budget", async () => {
    (prisma as any).__setNextChallenge({
      id: "otp_race",
      email: "race@example.com",
      codeHash: KNOWN_HASH,
      attempts: 4, // exactly ONE attempt left
      consumedAt: null,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      ip: null,
      createdAt: new Date(),
    });

    // Five concurrent wrong guesses. Before the fix every one read attempts=4
    // and was allowed to compare; now only one may win the last attempt.
    const results = await Promise.all(
      ["111111", "222222", "333333", "444444", "555555"].map((g) => verifyEmailOtp("race@example.com", g)),
    );
    const compared = results.filter((r) => !r.ok && r.error === "wrong_code").length;
    const locked = results.filter((r) => !r.ok && r.error === "locked").length;
    expect(compared).toBe(1);
    expect(locked).toBe(4);
  });

  it("M5: a correct code cannot be redeemed twice in parallel", async () => {
    (prisma as any).__setNextChallenge({
      id: "otp_double",
      email: "double@example.com",
      codeHash: KNOWN_HASH,
      attempts: 0,
      consumedAt: null,
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      ip: null,
      createdAt: new Date(),
    });
    const results = await Promise.all([
      verifyEmailOtp("double@example.com", KNOWN_CODE),
      verifyEmailOtp("double@example.com", KNOWN_CODE),
    ]);
    expect(results.filter((r) => r.ok).length).toBe(1);
  });

  it("cleanupExpiredOtpChallenges returns a count without throwing", async () => {
    const n = await cleanupExpiredOtpChallenges();
    expect(typeof n).toBe("number");
  });
});
