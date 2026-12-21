// tests/concierge-gate.test.ts
// Regression guards for the gate follow-ups (PR #40):
//  1. The concierge (voice/text assistant) must stay hidden for logged-out
//     visitors — the site gate walls pages/APIs, but the deterministic
//     assistant engine runs client-side, so the UI itself must not render.
//  2. Registration surfaces must state that registration is free and no
//     credit card is required (owner requirement).
// Source-assertion style, matching tests/regression-guards.test.ts.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("concierge hidden until verified login", () => {
  const src = read("src/components/concierge/concierge.tsx");

  it("checks the verified-session flag", () => {
    expect(src).toContain("useSession");
    expect(src).toContain("!sessionUser?.isVerified");
  });

  it("hides on the gate route itself", () => {
    expect(src).toContain('"/gate"');
  });
});

describe("free-registration messaging", () => {
  it("gate register tab states registration is free, no credit card", () => {
    const src = read("src/app/gate/gate-client.tsx");
    expect(src).toContain("Registration is free — no credit card required");
    expect(src).toContain("التسجيل مجاني — لا حاجة لبطاقة ائتمان");
  });

  it("/auth/register page states registration is free, no credit card", () => {
    const src = read("src/app/auth/register/page.tsx");
    expect(src).toContain("Registration is free — no credit card required");
    expect(src).toContain("التسجيل مجاني — لا حاجة لبطاقة ائتمان");
  });
});

describe("session staleness fixes (re-inspection)", () => {
  it("session provider always revalidates against /api/auth/me and clears stale cache on 401", () => {
    const src = read("src/lib/session-provider.tsx");
    expect(src).toContain('fetch("/api/auth/me")');
    expect(src).toContain("r.status === 401");
    // The old early-return-on-any-cache behaviour must not come back.
    expect(src).not.toContain("setSynced(true);\n        return;");
  });

  it("login page stores isVerified in the client session", () => {
    const src = read("src/app/auth/login/page.tsx");
    expect(src).toContain("isVerified: data.user.isVerified ?? true");
  });

  it("email-OTP verify response carries isVerified + phone", () => {
    const src = read("src/app/api/auth/email-otp/verify/route.ts");
    expect(src).toContain("isVerified: payload.isVerified === true");
    expect(src).toContain("phone: payload.phone");
  });

  it("profile PATCH response keeps role/isVerified in the returned user", () => {
    const src = read("src/app/api/user/profile/route.ts");
    expect(src).toContain("isVerified: updated.isVerified === true");
    expect(src).toContain("role: updated.role");
  });

  it("root layout only renders Concierge for verified sessions", () => {
    const src = read("src/app/layout.tsx");
    expect(src).toContain("verifySession");
    expect(src).toContain("showConcierge");
    expect(src).toContain("{showConcierge && <Concierge />}");
  });
});

describe("gate post-OTP redirect (stuck-popup regression)", () => {
  const src = read("src/app/gate/gate-client.tsx");

  it("uses hard navigation after successful OTP, never router.refresh()", () => {
    expect(src).toContain("window.location.href = landingTarget");
    expect(src).not.toContain("router.refresh()");
    expect(src).not.toContain("router.push(target)");
  });

  it("auto-redirects when a verified session already exists on /gate", () => {
    expect(src).toContain("sessionUser?.isVerified");
    expect(src).toContain("window.location.replace(landingTarget");
  });
});
