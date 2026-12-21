import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

/**
 * Phase 12 — Attorney Workspace security review.
 *
 * Structural tests verifying that the attorney workspace is built securely:
 * server-side auth, IDOR protection, scoped queries, audit logging.
 */

describe("Phase 12 — Attorney security review", () => {
  describe("Server-side authorization", () => {
    it("attorney layout uses requireLawyer (not just verifySession)", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/attorney/layout.tsx"), "utf-8");
      expect(source).toContain("requireLawyer");
    });

    it("requireLawyer resolves LawyerProfile by userId", () => {
      const source = readFileSync(resolve(process.cwd(), "src/lib/session-server.ts"), "utf-8");
      expect(source).toContain("requireLawyer");
      expect(source).toContain("lawyerProfile.findUnique");
      expect(source).toContain("userId: session.id");
    });

    it("requireLawyer returns lawyerId (not from URL/body)", () => {
      const source = readFileSync(resolve(process.cwd(), "src/lib/session-server.ts"), "utf-8");
      expect(source).toContain("lawyerId: profile.id");
    });
  });

  describe("IDOR protection in queries", () => {
    it("inquiries query scopes by lawyerId", () => {
      const source = readFileSync(resolve(process.cwd(), "src/lib/attorney/queries.ts"), "utf-8");
      expect(source).toContain("where: { lawyerId }");
      // Inquiry detail uses findFirst with lawyerId (not findUnique by id alone)
      expect(source).toContain("findFirst");
    });

    it("appointment detail scopes by lawyerProfileId", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/attorney/appointments/[id]/page.tsx"), "utf-8");
      expect(source).toContain("lawyerProfileId: lawyerId");
    });

    it("consultation detail scopes by lawyerId", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/attorney/consultations/[id]/page.tsx"), "utf-8");
      expect(source).toContain("lawyerId");
    });

    it("client detail checks for legitimate relationship", () => {
      const source = readFileSync(resolve(process.cwd(), "src/lib/attorney/queries.ts"), "utf-8");
      expect(source).toContain("hasRelationship");
      expect(source).toContain("hasMatter");
      expect(source).toContain("hasConsultation");
      expect(source).toContain("No relationship → IDOR protection");
    });

    it("messages query scopes by lawyerId", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/attorney/messages/page.tsx"), "utf-8");
      expect(source).toContain("lawyerId");
    });

    it("documents come from matters assigned to this attorney", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/attorney/documents/page.tsx"), "utf-8");
      expect(source).toContain("lawyerId");
      expect(source).toContain("legalMatter.findMany");
    });
  });

  describe("API route authorization", () => {
    const apiRoutes = [
      "src/app/api/attorney/inquiries/[id]/accept/route.ts",
      "src/app/api/attorney/inquiries/[id]/decline/route.ts",
      "src/app/api/attorney/appointments/[id]/confirm/route.ts",
      "src/app/api/attorney/appointments/[id]/cancel/route.ts",
      "src/app/api/attorney/appointments/[id]/complete/route.ts",
      "src/app/api/attorney/consultations/[id]/complete/route.ts",
      "src/app/api/attorney/messages/route.ts",
    ];

    for (const route of apiRoutes) {
      it(`${route} uses requireLawyer() or requireVerifiedLawyer()`, () => {
        const source = readFileSync(resolve(process.cwd(), route), "utf-8");
        expect(source).toMatch(/requireLawyer|requireVerifiedLawyer/);
      });

      it(`${route} uses lawyerId from session (not body)`, () => {
        const source = readFileSync(resolve(process.cwd(), route), "utf-8");
        expect(source).toContain("lawyerId");
        // Should NOT accept lawyerId from request body
        expect(source).not.toContain("body.lawyerId");
      });
    }
  });

  describe("Audit logging", () => {
    it("accept inquiry is audited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/inquiries/[id]/accept/route.ts"), "utf-8");
      expect(source).toContain("audit(");
      expect(source).toContain("inquiry.accepted");
    });

    it("decline inquiry is audited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/inquiries/[id]/decline/route.ts"), "utf-8");
      expect(source).toContain("audit(");
      expect(source).toContain("inquiry.declined");
    });

    it("appointment actions are audited", () => {
      for (const action of ["confirm", "cancel", "complete"]) {
        const source = readFileSync(resolve(process.cwd(), `src/app/api/attorney/appointments/[id]/${action}/route.ts`), "utf-8");
        expect(source).toContain("audit(");
      }
    });

    it("consultation completion is audited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/consultations/[id]/complete/route.ts"), "utf-8");
      expect(source).toContain("audit(");
    });

    it("answer publishing is audited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/questions/[id]/answer/route.ts"), "utf-8");
      expect(source).toContain("audit(");
      expect(source).toContain("question.answered");
    });

    it("profile update is audited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/profile/route.ts"), "utf-8");
      expect(source).toContain("audit(");
      expect(source).toContain("profile.updated");
    });
  });

  describe("Rate limiting on attorney mutations", () => {
    it("answer route is rate-limited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/questions/[id]/answer/route.ts"), "utf-8");
      expect(source).toContain("checkRateLimitAsync");
    });

    it("message send is rate-limited", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/messages/route.ts"), "utf-8");
      expect(source).toContain("checkRateLimitAsync");
    });
  });

  describe("Privacy boundaries", () => {
    it("old lawyer dashboard redirects to /attorney", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/lawyer/dashboard/page.tsx"), "utf-8");
      expect(source).toContain('redirect("/attorney")');
    });

    it("answer includes legal disclaimer", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/api/attorney/questions/[id]/answer/route.ts"), "utf-8");
      expect(source).toContain("disclaimer");
      expect(source).toContain("لا تُنشئ علاقة محاماة");
      expect(source).toContain("does not create an attorney-client relationship");
    });

    it("AI analysis in inquiry detail is labeled as not legal advice", () => {
      const source = readFileSync(resolve(process.cwd(), "src/app/attorney/inquiries/[id]/page.tsx"), "utf-8");
      expect(source).toContain("Auto-generated");
      expect(source).toContain("not legal advice");
    });
  });
});
