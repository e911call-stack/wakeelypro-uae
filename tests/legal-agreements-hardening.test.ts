// Regression tests for the signing-flow hardening (Dec 2026 review).
// Each block names the defect it pins. Pure-logic checks run directly; the
// structural checks read the source so a refactor cannot silently drop a guard.
import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { redactAnalyticsUrl, sanitizeAnalyticsProperties } from "@/lib/analytics-url";
import {
  isOtpProofFresh,
  OTP_PROOF_TTL_MS,
  resolveSigningPepper,
  DEV_PEPPER_FALLBACK,
} from "@/lib/legal-agreements/guards";
import { generateSigningToken, hashSigningToken, verifySigningToken } from "@/lib/legal-agreements/tokens";

const read = (p: string) => readFileSync(resolve(process.cwd(), p), "utf-8");

describe("regression: signing tokens must not leave the browser (analytics leak)", () => {
  it("redacts the bearer token from /sign/<token> URLs", () => {
    const url = "https://wakeelypro.ae/sign/Abc123_secret-TOKEN_value-xyz?lang=ar";
    const out = redactAnalyticsUrl(url);
    expect(out).toBe("https://wakeelypro.ae/sign/[redacted]?lang=ar");
    expect(out).not.toContain("Abc123");
  });

  it("redacts the esign API path too", () => {
    expect(redactAnalyticsUrl("https://x.test/api/esign/SECRETTOKEN/otp")).toBe(
      "https://x.test/api/esign/[redacted]/otp",
    );
  });

  it("leaves ordinary URLs untouched", () => {
    const url = "https://wakeelypro.ae/app/contracts?page=2";
    expect(redactAnalyticsUrl(url)).toBe(url);
  });

  it("scrubs URL-bearing analytics properties, including referrers", () => {
    const props = sanitizeAnalyticsProperties({
      $current_url: "https://wakeelypro.ae/sign/SECRET123456789012345678901234",
      $referrer: "https://mail.example/sign/SECRET123456789012345678901234",
      plan: "free",
      count: 3,
    });
    expect(props.$current_url).toBe("https://wakeelypro.ae/sign/[redacted]");
    expect(props.$referrer).toBe("https://mail.example/sign/[redacted]");
    expect(props.plan).toBe("free");
    expect(props.count).toBe(3);
  });

  it("the pageview capture and PostHog init both route through the redactor", () => {
    expect(read("src/components/posthog-pageview.tsx")).toContain("redactAnalyticsUrl(window.location.href)");
    expect(read("src/instrumentation-client.ts")).toContain("sanitize_properties");
    expect(read("src/instrumentation-client.ts")).toContain("redactAnalyticsUrl");
  });
});

describe("regression: the token pepper must not fall back to a public string in production", () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it("throws in production when JWT_SECRET is missing", () => {
    expect(() => resolveSigningPepper({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(/JWT_SECRET/);
  });

  it("throws in production when JWT_SECRET is the .env.example placeholder", () => {
    expect(() =>
      resolveSigningPepper({
        NODE_ENV: "production",
        JWT_SECRET: "please-change-me-to-a-32-char-or-longer-random-secret",
      } as NodeJS.ProcessEnv),
    ).toThrow();
  });

  it("uses the real secret when one is configured", () => {
    expect(
      resolveSigningPepper({ NODE_ENV: "production", JWT_SECRET: "a-real-random-secret-value-0123456789" } as NodeJS.ProcessEnv),
    ).toBe("a-real-random-secret-value-0123456789");
  });

  it("allows the dev fallback outside production only", () => {
    expect(resolveSigningPepper({ NODE_ENV: "test" } as NodeJS.ProcessEnv)).toBe(DEV_PEPPER_FALLBACK);
  });

  it("token hashing round-trips under the configured pepper", () => {
    process.env.JWT_SECRET = "a-real-random-secret-value-0123456789";
    const t = generateSigningToken();
    expect(verifySigningToken(t.raw, hashSigningToken(t.raw))).toBe(true);
    expect(verifySigningToken("wrong", t.hash)).toBe(false);
  });
});

describe("regression: the OTP proof is not bound to the IP address (mobile signers were blocked)", () => {
  it("is fresh within the 15-minute window", () => {
    const now = Date.now();
    expect(isOtpProofFresh({ otpVerifiedAt: new Date(now - 60_000) }, now)).toBe(true);
  });

  it("expires after the window", () => {
    const now = Date.now();
    expect(isOtpProofFresh({ otpVerifiedAt: new Date(now - OTP_PROOF_TTL_MS - 1) }, now)).toBe(false);
  });

  it("is not fresh when no OTP was verified", () => {
    expect(isOtpProofFresh({ otpVerifiedAt: null })).toBe(false);
  });

  it("the signing service no longer compares the OTP IP to the signing IP", () => {
    const src = read("src/lib/legal-agreements/service.ts");
    expect(src).toContain("isOtpProofFresh(signer)");
    expect(src).not.toMatch(/otpVerifiedIp\s*===\s*ctx\.ip/);
  });
});

describe("regression: state changes are serialised and archive before commit", () => {
  const src = () => read("src/lib/legal-agreements/service.ts");

  it("every sign, decline, send, resend and revoke runs under the dispatch lock", () => {
    const s = src();
    expect(s).toContain("pg_advisory_xact_lock");
    for (const fn of ["sendDispatch", "resendDispatch", "revokeDispatch", "signByToken", "declineByToken"]) {
      const start = s.indexOf(`export async function ${fn}(`);
      const body = s.slice(start, start + 1400);
      expect(body, `${fn} must take the lock`).toContain("withDispatchLock(");
    }
  });

  it("archive failures throw instead of returning null (fail closed)", () => {
    const s = src();
    expect(s).not.toMatch(/return null;\s*\n\s*}\s*\n\s*try/);
    expect(s).toContain('"archive_unavailable"');
    expect(s).toContain('"archive_failed"');
  });

  it("the sealed PDF is archived before the signer and dispatch are committed", () => {
    const s = src();
    const start = s.indexOf("export async function signByToken(");
    const body = s.slice(start, s.indexOf("export async function declineByToken("));
    const archiveAt = body.indexOf("signed-${uniqueSuffix()}.pdf");
    const commitAt = body.indexOf("await prisma.legalAgreementSigner.update({");
    expect(archiveAt).toBeGreaterThan(-1);
    expect(commitAt).toBeGreaterThan(archiveAt);
  });

  it("archived objects get unique names so a retry never overwrites an existing PDF", () => {
    const s = src();
    expect(s).toContain("unsigned-${uniqueSuffix()}.pdf");
    expect(s).toContain("signatures/${signer.id}-${uniqueSuffix()}.png");
  });

  it("the send path refuses to email without the archived PDF", () => {
    const s = src();
    expect(s).toContain("attachments: [");
    expect(s).not.toMatch(/attachments: unsignedBytes\s*\n?\s*\?/);
  });
});
