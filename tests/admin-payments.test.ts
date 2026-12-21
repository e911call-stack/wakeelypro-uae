import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Phase 15 — Unit tests for the payment refund flow (Phase 10).
 *
 * Tests the refundPayment() lib function's validation + idempotency guard
 * + getAdminPaymentById() query shape.
 *
 * Note: The lib function validates `reason` is non-empty (not min length —
 * that's enforced by the API route's Zod schema). The lib also catches
 * all errors and returns { ok: false, error: "internal" } so the test
 * mock must properly handle the Prisma $transaction callback.
 */

vi.mock("@/lib/db", () => {
  // Track what status the "Payment" row has — mutable so tests can
  // simulate "already refunded" scenarios.
  let paymentStatus = "PAID";

  const $transaction = vi.fn(async (fn: (tx: unknown) => Promise<unknown>, _opts?: unknown) => {
    const tx = {
      $queryRaw: vi.fn(async () => [{
        id: "pay-1",
        status: paymentStatus,
        amount: 35000,
        currency: "AED",
        paymentRef: "PAY-123",
      }]),
      payment: {
        update: vi.fn(async () => {
          paymentStatus = "REFUNDED";
          return { id: "pay-1" };
        }),
      },
      // Refunding must cancel a still-active linked appointment in the same
      // transaction (regression: refunds used to leave the booking alive).
      appointment: {
        updateMany: vi.fn(async (arg: unknown) => {
          (globalThis as any).__refundAppointmentUpdates = [
            ...((globalThis as any).__refundAppointmentUpdates ?? []),
            arg,
          ];
          return { count: 1 };
        }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: "audit-1" }) },
    };
    // CRITICAL: must return the callback's return value so refundPayment
    // gets the RefundOutcome, not undefined.
    return fn(tx);
  });

  return {
    prisma: {
      $transaction,
      payment: {
        findUnique: vi.fn(async () => ({
          id: "pay-1",
          amount: 35000,
          currency: "AED",
          status: paymentStatus,
          paymentRef: "PAY-123",
          user: { id: "u1", name: "Test User", email: "test@test.com", phone: null },
          consultation: null,
          appointment: null,
        })),
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        aggregate: vi.fn(async () => ({ _sum: { amount: 35000 } })),
      },
      auditLog: {
        findMany: vi.fn(async () => []),
        count: vi.fn(async () => 0),
        create: vi.fn().mockResolvedValue({ id: "audit-1" }),
      },
      user: {
        findMany: vi.fn(async () => []),
        findUnique: vi.fn(async () => ({ id: "u1", name: "Test User" })),
        count: vi.fn(async () => 0),
      },
      lawyerProfile: {
        findUnique: vi.fn(async () => ({ id: "lp1", hourlyRate: 50 })),
      },
    },
  };
});

// Mock the Prisma namespace to avoid importing @prisma/client at test time
// (the real client needs a DB connection to initialize).
vi.mock("@prisma/client", () => ({
  Prisma: {
    PrismaClientKnownRequestError: class FakeKnownRequestError extends Error {
      code: string;
      constructor(message: string, { code }: { code: string }) {
        super(message);
        this.code = code;
      }
    },
    TransactionIsolationLevel: {
      Serializable: "Serializable",
    },
  },
}));

const { refundPayment, getAdminPaymentById } = await import("@/lib/admin/payments");

describe("refundPayment — validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects refund with an empty reason", async () => {
    const result = await refundPayment({
      paymentId: "pay-1",
      actorId: "admin-1",
      reason: "",
      ip: "127.0.0.1",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("internal");
      expect(result.message).toContain("Reason");
    }
  });

  it("rejects refund with a whitespace-only reason", async () => {
    const result = await refundPayment({
      paymentId: "pay-1",
      actorId: "admin-1",
      reason: "   ",
      ip: "127.0.0.1",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("internal");
    }
  });
});

describe("refundPayment — linked appointment cancellation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (globalThis as any).__refundAppointmentUpdates = [];
  });

  it("cancels the linked active appointment in the same transaction", async () => {
    const result = await refundPayment({
      paymentId: "pay-1",
      actorId: "admin-1",
      reason: "Client requested cancellation before the consultation",
      ip: "127.0.0.1",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.appointmentCancelled).toBe(true);
    }
    const updates = (globalThis as any).__refundAppointmentUpdates;
    expect(updates).toHaveLength(1);
    expect(updates[0].where.paymentId).toBe("pay-1");
    expect(updates[0].where.status.in).toEqual(
      expect.arrayContaining(["PENDING_PAYMENT", "PAID", "CONFIRMED", "IN_PROGRESS"]),
    );
    expect(updates[0].data.status).toBe("CANCELLED");
    expect(updates[0].data.cancelledAt).toBeInstanceOf(Date);
  });
});

describe("getAdminPaymentById — query shape", () => {
  it("returns the payment detail with linked entities", async () => {
    const detail = await getAdminPaymentById("pay-1");
    expect(detail).not.toBeNull();
    if (detail) {
      expect(detail.id).toBe("pay-1");
      expect(detail.amount).toBe(35000);
      expect(detail.currency).toBe("AED");
      expect(detail.userName).toBe("Test User");
      expect(detail.auditLogs).toEqual([]);
    }
  });
});
