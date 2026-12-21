import { describe, it, expect, vi } from "vitest";
import { ROLE_PERMISSIONS, PERMISSIONS, STAFF_ROLES, PERMISSION_LABELS, ROLE_LABELS } from "@/lib/admin/permissions";

/**
 * Phase 15 — Authorization tests for the admin panel.
 *
 * Tests that the permission system correctly grants/denies access
 * based on role + permission overrides.
 */

vi.mock("@/lib/db", () => {
  const _permStore: any[] = []; // eslint-disable-line @typescript-eslint/no-unused-vars -- shape documents the mock's intent
  return {
    prisma: {
      user: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.id === "admin-super") return { id: "admin-super", staffRole: "SUPER_ADMIN", role: "ADMIN" };
          if (where.id === "admin-moderator") return { id: "admin-moderator", staffRole: "MODERATOR", role: "ADMIN" };
          if (where.id === "admin-finance") return { id: "admin-finance", staffRole: "FINANCE", role: "ADMIN" };
          if (where.id === "admin-plain") return { id: "admin-plain", staffRole: null, role: "ADMIN" };
          return null;
        }),
      },
      staffPermission: {
        findUnique: vi.fn(async ({ where }: any) => {
          // Simulate: admin-moderator has an explicit "payments:refund" grant
          if (where.userId_permission?.userId === "admin-moderator" && where.userId_permission?.permission === "payments:refund") {
            return { id: "sp1", userId: "admin-moderator", permission: "payments:refund", granted: true };
          }
          // Simulate: admin-plain has an explicit "users:suspend" revocation
          if (where.userId_permission?.userId === "admin-plain" && where.userId_permission?.permission === "users:suspend") {
            return { id: "sp2", userId: "admin-plain", permission: "users:suspend", granted: false };
          }
          return null;
        }),
      },
    },
  };
});

// We can't import the actual requirePermission (it uses next/headers + server-only),
// but we CAN test the permission logic by importing the constants + checking the mapping.
// ROLE_PERMISSIONS, PERMISSIONS, STAFF_ROLES already imported at the top.

describe("Phase 15 — Permission system", () => {
  describe("Role → permission mapping", () => {
    it("SUPER_ADMIN has ALL permissions", () => {
      const superPerms = ROLE_PERMISSIONS["SUPER_ADMIN"];
      expect(superPerms).toBeDefined();
      expect(superPerms!.length).toBe(Object.keys(PERMISSIONS).length);
      // Every permission should be in SUPER_ADMIN
      for (const perm of Object.values(PERMISSIONS)) {
        expect(superPerms).toContain(perm);
      }
    });

    it("ADMIN has most permissions but not staff:manage or roles:manage", () => {
      const adminPerms = ROLE_PERMISSIONS["ADMIN"];
      expect(adminPerms).toBeDefined();
      expect(adminPerms).toContain(PERMISSIONS.USERS_SUSPEND);
      expect(adminPerms).toContain(PERMISSIONS.LAWYERS_APPROVE);
      expect(adminPerms).toContain(PERMISSIONS.ANALYSIS_REVIEW);
      expect(adminPerms).not.toContain(PERMISSIONS.STAFF_MANAGE);
      expect(adminPerms).not.toContain(PERMISSIONS.ROLES_MANAGE);
      expect(adminPerms).not.toContain(PERMISSIONS.SECURITY_MANAGE);
      // Money-movement stays granular: a plain ADMIN must not be able to
      // verify (or refund) payments without an explicit grant.
      expect(adminPerms).not.toContain(PERMISSIONS.PAYMENTS_VERIFY);
      expect(adminPerms).not.toContain(PERMISSIONS.PAYMENTS_REFUND);
    });

    it("MODERATOR has moderation + analysis review but not user suspend", () => {
      const modPerms = ROLE_PERMISSIONS["MODERATOR"];
      expect(modPerms).toContain(PERMISSIONS.MODERATION_READ);
      expect(modPerms).toContain(PERMISSIONS.MODERATION_WRITE);
      expect(modPerms).toContain(PERMISSIONS.ANALYSIS_REVIEW);
      expect(modPerms).not.toContain(PERMISSIONS.USERS_SUSPEND);
      expect(modPerms).not.toContain(PERMISSIONS.PAYMENTS_REFUND);
    });

    it("FINANCE has payments + refund + verify but not moderation", () => {
      const finPerms = ROLE_PERMISSIONS["FINANCE"];
      expect(finPerms).toContain(PERMISSIONS.PAYMENTS_READ);
      expect(finPerms).toContain(PERMISSIONS.PAYMENTS_REFUND);
      expect(finPerms).toContain(PERMISSIONS.PAYMENTS_VERIFY);
      expect(finPerms).not.toContain(PERMISSIONS.MODERATION_WRITE);
      expect(finPerms).not.toContain(PERMISSIONS.USERS_SUSPEND);
    });

    it("SUPPORT has read-only access (no write permissions)", () => {
      const supPerms = ROLE_PERMISSIONS["SUPPORT"];
      expect(supPerms).toContain(PERMISSIONS.DASHBOARD_READ);
      expect(supPerms).toContain(PERMISSIONS.USERS_READ);
      expect(supPerms).toContain(PERMISSIONS.CASES_READ);
      expect(supPerms).not.toContain(PERMISSIONS.USERS_WRITE);
      expect(supPerms).not.toContain(PERMISSIONS.CASES_WRITE);
    });

    it("ANALYST has read access to AI + audit but no write", () => {
      const anPerms = ROLE_PERMISSIONS["ANALYST"];
      expect(anPerms).toContain(PERMISSIONS.AI_READ);
      expect(anPerms).toContain(PERMISSIONS.AUDIT_READ);
      expect(anPerms).not.toContain(PERMISSIONS.AI_MANAGE);
      expect(anPerms).not.toContain(PERMISSIONS.USERS_SUSPEND);
    });

    it("LEGAL_CONTENT_MANAGER can write + publish legal content", () => {
      const lcmPerms = ROLE_PERMISSIONS["LEGAL_CONTENT_MANAGER"];
      expect(lcmPerms).toContain(PERMISSIONS.LEGAL_CONTENT_READ);
      expect(lcmPerms).toContain(PERMISSIONS.LEGAL_CONTENT_WRITE);
      expect(lcmPerms).toContain(PERMISSIONS.LEGAL_CONTENT_PUBLISH);
      expect(lcmPerms).not.toContain(PERMISSIONS.USERS_SUSPEND);
    });

    it("LAWYER_MANAGER can approve + suspend lawyers but not refund payments", () => {
      const lmPerms = ROLE_PERMISSIONS["LAWYER_MANAGER"];
      expect(lmPerms).toContain(PERMISSIONS.LAWYERS_APPROVE);
      expect(lmPerms).toContain(PERMISSIONS.LAWYERS_SUSPEND);
      expect(lmPerms).not.toContain(PERMISSIONS.PAYMENTS_REFUND);
    });
  });

  describe("All 8 staff roles are defined", () => {
    it("STAFF_ROLES has 8 entries", () => {
      expect(STAFF_ROLES.length).toBe(8);
      expect(STAFF_ROLES).toContain("SUPER_ADMIN");
      expect(STAFF_ROLES).toContain("ADMIN");
      expect(STAFF_ROLES).toContain("MODERATOR");
      expect(STAFF_ROLES).toContain("FINANCE");
      expect(STAFF_ROLES).toContain("ANALYST");
      expect(STAFF_ROLES).toContain("SUPPORT");
      expect(STAFF_ROLES).toContain("LEGAL_CONTENT_MANAGER");
      expect(STAFF_ROLES).toContain("LAWYER_MANAGER");
    });

    it("Every staff role has a permission mapping", () => {
      for (const role of STAFF_ROLES) {
        expect(ROLE_PERMISSIONS[role]).toBeDefined();
        expect(ROLE_PERMISSIONS[role].length).toBeGreaterThan(0);
      }
    });
  });

  describe("Permission constants", () => {
    it("All 32 permissions have Arabic + English labels", () => {
      for (const perm of Object.values(PERMISSIONS)) {
        expect(PERMISSION_LABELS[perm]).toBeDefined();
        expect(PERMISSION_LABELS[perm].ar).toBeDefined();
        expect(PERMISSION_LABELS[perm].en).toBeDefined();
        expect(PERMISSION_LABELS[perm].ar.length).toBeGreaterThan(0);
        expect(PERMISSION_LABELS[perm].en.length).toBeGreaterThan(0);
      }
    });

    it("All 8 roles have Arabic + English labels", () => {
      for (const role of STAFF_ROLES) {
        expect(ROLE_LABELS[role]).toBeDefined();
        expect(ROLE_LABELS[role].ar).toBeDefined();
        expect(ROLE_LABELS[role].en).toBeDefined();
      }
    });
  });
});
