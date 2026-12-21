import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Regression: a valid-signature JWT must not be enough to act on user data.
 * Covers suspension, demotion, sign-out (sessionVersion bump), and the admin
 * second-factor gate.
 */

const { verifySessionMock, userFindUnique } = vi.hoisted(() => ({
  verifySessionMock: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  verifySession: verifySessionMock,
}));

vi.mock("@/lib/db", () => ({
  prisma: { user: { findUnique: userFindUnique } },
}));

import { verifySessionStrict } from "@/lib/session-server";

const TOKEN = { id: "user_1", role: "ADMIN", sessionVersion: 3, twoFaDone: false };

describe("verifySessionStrict", () => {
  beforeEach(() => {
    verifySessionMock.mockReset();
    userFindUnique.mockReset();
  });

  it("returns null when there is no token", async () => {
    verifySessionMock.mockResolvedValue(null);
    expect(await verifySessionStrict()).toBeNull();
  });

  it("returns null for a suspended (revoked) user even with a valid token", async () => {
    verifySessionMock.mockResolvedValue({ ...TOKEN, role: "CITIZEN" });
    userFindUnique.mockResolvedValue({
      role: "CITIZEN",
      sessionVersion: 3,
      revokedAt: new Date(),
      twoFactorEnabled: false,
    });
    expect(await verifySessionStrict()).toBeNull();
  });

  it("returns null after a sign-out / revocation bumped sessionVersion", async () => {
    verifySessionMock.mockResolvedValue({ ...TOKEN, role: "CITIZEN" });
    userFindUnique.mockResolvedValue({
      role: "CITIZEN",
      sessionVersion: 4,
      revokedAt: null,
      twoFactorEnabled: false,
    });
    expect(await verifySessionStrict()).toBeNull();
  });

  it("returns the LIVE role when a token says ADMIN but the user was demoted", async () => {
    verifySessionMock.mockResolvedValue({ ...TOKEN, role: "ADMIN" });
    userFindUnique.mockResolvedValue({
      role: "LAWYER",
      sessionVersion: 3,
      revokedAt: null,
      twoFactorEnabled: false,
    });
    const s = await verifySessionStrict();
    expect(s).not.toBeNull();
    expect(s!.role).toBe("LAWYER");
  });

  it("refuses an admin with 2FA enabled who has not completed the second factor", async () => {
    verifySessionMock.mockResolvedValue({ ...TOKEN, twoFaDone: false });
    userFindUnique.mockResolvedValue({
      role: "ADMIN",
      sessionVersion: 3,
      revokedAt: null,
      twoFactorEnabled: true,
    });
    expect(await verifySessionStrict()).toBeNull();
  });

  it("allows an admin with 2FA enabled once the second factor is complete", async () => {
    verifySessionMock.mockResolvedValue({ ...TOKEN, twoFaDone: true });
    userFindUnique.mockResolvedValue({
      role: "ADMIN",
      sessionVersion: 3,
      revokedAt: null,
      twoFactorEnabled: true,
    });
    const s = await verifySessionStrict();
    expect(s).not.toBeNull();
    expect(s!.role).toBe("ADMIN");
  });

  it("allows a normal, current user", async () => {
    verifySessionMock.mockResolvedValue({ ...TOKEN, role: "CITIZEN" });
    userFindUnique.mockResolvedValue({
      role: "CITIZEN",
      sessionVersion: 3,
      revokedAt: null,
      twoFactorEnabled: false,
    });
    const s = await verifySessionStrict();
    expect(s).not.toBeNull();
    expect(s!.id).toBe("user_1");
  });
});
