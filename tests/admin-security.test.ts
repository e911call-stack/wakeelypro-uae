import { describe, it, expect } from "vitest";

/**
 * Phase 15 — Security review checklist.
 *
 * These tests verify that key security properties hold in the codebase.
 * They're structural/introspective — they check that the code is
 * structured in a secure way, not that it behaves correctly at runtime
 * (that's covered by the other test files).
 */

describe("Phase 15 — Security review", () => {
  describe("Cookie security", () => {
    it("sessionCookieOptions sets secure based on NODE_ENV", async () => {
      // We can't import the actual function (it uses server-only + next/headers),
      // but we can verify the logic by checking the source code contains the right check.
      const fs = await import("fs");
      const path = await import("path");
      const authSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/auth.ts"),
        "utf-8",
      );

      // The cookie options must use process.env.NODE_ENV === "production" for secure
      expect(authSource).toContain("secure: process.env.NODE_ENV === \"production\"");
      expect(authSource).toContain("httpOnly: true");
      expect(authSource).toContain("sameSite: \"lax\"");
    });

    it("destroySessionCookie respects NODE_ENV for secure flag", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const authSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/auth.ts"),
        "utf-8",
      );
      // The destroy function should also use NODE_ENV for the secure flag
      expect(authSource).toContain("NODE_ENV === \"production\"");
    });
  });

  describe("Rate limiting", () => {
    it("fails closed in production without Upstash", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const rlSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/rate-limit.ts"),
        "utf-8",
      );
      // Must have a production fail-closed path
      expect(rlSource).toContain("NODE_ENV === \"production\"");
      expect(rlSource).toContain("failing closed");
    });

    it("test-login bypass is scoped to test-login: keys only", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const rlSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/rate-limit.ts"),
        "utf-8",
      );
      expect(rlSource).toContain("key.startsWith(\"test-login:\")");
    });
  });

  describe("Admin authorization", () => {
    it("admin layout uses requireAdmin (not just verifySession)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const layoutSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/admin/layout.tsx"),
        "utf-8",
      );
      expect(layoutSource).toContain("requireAdmin");
    });

    it("requireAdmin calls requireFreshRole (not just verifySession)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const sessionSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/session-server.ts"),
        "utf-8",
      );
      expect(sessionSource).toContain("requireFreshRole(\"ADMIN\")");
      expect(sessionSource).toContain("sessionVersion");
      expect(sessionSource).toContain("revokedAt");
    });
  });

  describe("OTP security", () => {
    it("OTP codes are hashed (never stored plaintext in DB)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const otpSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/email-otp.ts"),
        "utf-8",
      );
      // Must use SHA-256 hashing
      expect(otpSource).toContain("createHash(\"sha256\")");
      // Must store as codeHash
      expect(otpSource).toContain("codeHash");
      // Must NOT have a field like `code: String` in the Prisma schema
      const schemaSource = fs.readFileSync(
        path.resolve(process.cwd(), "prisma/schema.prisma"),
        "utf-8",
      );
      const otpModelMatch = schemaSource.match(/model OtpChallenge \{[\s\S]*?\}/);
      expect(otpModelMatch).toBeTruthy();
      // The model should have codeHash, not a plaintext code field
      expect(otpModelMatch![0]).toContain("codeHash");
      expect(otpModelMatch![0]).not.toContain("code    String");
      expect(otpModelMatch![0]).not.toContain("code     String");
    });

    it("OTP verification uses timingSafeEqual (constant-time)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const otpSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/email-otp.ts"),
        "utf-8",
      );
      expect(otpSource).toContain("timingSafeEqual");
    });

    it("OTP has max attempts lockout (5)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const otpSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/email-otp.ts"),
        "utf-8",
      );
      expect(otpSource).toContain("OTP_MAX_ATTEMPTS");
      expect(otpSource).toContain("5");
    });

    it("consumed OTP challenges can't be replayed", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const otpSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/email-otp.ts"),
        "utf-8",
      );
      expect(otpSource).toContain("consumedAt");
      expect(otpSource).toContain("consumedAt: now");
    });
  });

  describe("Storage security", () => {
    it("storage uses private access (not public)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const storageSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/lib/storage.ts"),
        "utf-8",
      );
      // Should mention private access
      expect(storageSource).toContain("private");
    });

    it("download route checks ownership before issuing signed URL", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const downloadSource = fs.readFileSync(
        path.resolve(process.cwd(), "src/app/api/documents/[id]/download/route.ts"),
        "utf-8",
      );
      // Ownership is enforced before any signed URL is issued. Wrong-owner
      // requests return 404 (not 403) so callers can't enumerate document IDs.
      expect(downloadSource).toContain("not_found");
      expect(downloadSource).toContain("session.role");
      // Ensure the ownership check happens before the signed URL is issued.
      const ownershipIdx = downloadSource.indexOf("session.role");
      const signIdx = downloadSource.indexOf("await getSignedDownloadUrl");
      expect(ownershipIdx).toBeGreaterThan(-1);
      expect(signIdx).toBeGreaterThan(ownershipIdx);
    });
  });

  describe("CSP headers", () => {
    it("next.config has Content-Security-Policy header", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const configSource = fs.readFileSync(
        path.resolve(process.cwd(), "next.config.mjs"),
        "utf-8",
      );
      expect(configSource).toContain("Content-Security-Policy");
      expect(configSource).toContain("frame-ancestors 'none'");
      expect(configSource).toContain("Strict-Transport-Security");
    });

    it("CSP does not include supabase.co", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const configSource = fs.readFileSync(
        path.resolve(process.cwd(), "next.config.mjs"),
        "utf-8",
      );
      expect(configSource).not.toContain("supabase.co");
    });
  });

  describe("Env var safety", () => {
    it("no NEXT_PUBLIC_ vars hold secrets (grep source)", async () => {
      const fs = await import("fs");
      const path = await import("path");
      const envExample = fs.readFileSync(
        path.resolve(process.cwd(), ".env.example"),
        "utf-8",
      );
      // NEXT_PUBLIC_ vars should only be non-secret (SITE_URL, POSTHOG, SENTRY_DSN)
      const lines = envExample.split("\n");
      const publicVars = lines.filter((l) => l.startsWith("NEXT_PUBLIC_") && !l.startsWith("#"));
      for (const line of publicVars) {
        const key = line.split("=")[0];
        // These are OK to be NEXT_PUBLIC_
        const safePublic = ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_POSTHOG_HOST", "NEXT_PUBLIC_POSTHOG_KEY", "NEXT_PUBLIC_SENTRY_DSN"];
        if (!safePublic.includes(key)) {
          // Any other NEXT_PUBLIC_ var should be commented out
          expect(line.startsWith("#")).toBe(true);
        }
      }
    });
  });
});
