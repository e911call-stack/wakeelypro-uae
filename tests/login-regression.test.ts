import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/**
 * Regression guards for the email-OTP login/registration path.
 *
 * These protect two past incidents (see NOTES.md):
 *   1. EMAIL_DEV_BYPASS must NEVER return a login code to the client in
 *      production. Returning codes in the API response let anyone log in as
 *      anyone with only an email address.
 *   2. When the email provider fails, the caller must get a real error with
 *      the provider message, not a silent success. A silent failure is how
 *      new users ended up unable to register with no visible cause.
 */

const { sendEmailMock } = vi.hoisted(() => ({
  sendEmailMock: vi.fn(async () => {}),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    otpChallenge: {
      create: vi.fn(async ({ data }: { data: unknown }) => ({ ...(data as object), id: "otp_reg_1" })),
      findFirst: vi.fn(async () => null),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
  },
}));

vi.mock("@/lib/email", () => ({
  sendEmail: sendEmailMock,
}));

// The route does rate-limiting and auditing against Upstash/Postgres; stub those
// so the real route + real sendEmailOtp run end to end.
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimitAsync: vi.fn(async () => ({ allowed: true })),
}));
vi.mock("@/lib/audit", () => ({
  audit: vi.fn(async () => {}),
}));

import { sendEmailOtp } from "@/lib/email-otp";
import { POST as requestOtp } from "@/app/api/auth/email-otp/request/route";

const ORIGINAL_ENV = { ...process.env };

function setEnv(overrides: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

describe("login regression guards", () => {
  beforeEach(() => {
    sendEmailMock.mockClear();
    sendEmailMock.mockImplementation(async () => {});
    setEnv({ JWT_SECRET: "test-secret-at-least-32-chars-long-xxx" });
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("production ignores EMAIL_DEV_BYPASS: sends the real email and returns no devCode", async () => {
    setEnv({ NODE_ENV: "production", EMAIL_DEV_BYPASS: "true" });

    const result = await sendEmailOtp("new.user@example.com", { role: "CITIZEN" });

    expect(result.ok).toBe(true);
    expect(result.devCode).toBeUndefined();
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledWith(expect.objectContaining({ to: "new.user@example.com" }));
  });

  it("outside production, EMAIL_DEV_BYPASS still returns devCode for local testing", async () => {
    setEnv({ NODE_ENV: "development", EMAIL_DEV_BYPASS: "true" });

    const result = await sendEmailOtp("dev@example.com", { role: "CITIZEN" });

    expect(result.ok).toBe(true);
    expect(result.devCode).toMatch(/^\d{6}$/);
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it("production email failure returns send_failed with the provider message (never a silent success)", async () => {
    setEnv({ NODE_ENV: "production", EMAIL_DEV_BYPASS: undefined });
    sendEmailMock.mockImplementation(async () => {
      throw new Error("Resend sandbox: can only send to account owner");
    });

    const result = await sendEmailOtp("new.user@example.com", { role: "CITIZEN" });

    expect(result.ok).toBe(false);
    expect(result.error).toBe("send_failed");
    expect(result.providerError).toContain("sandbox");
    expect(result.devCode).toBeUndefined();
  });
});

/**
 * Route-level checks: what the CLIENT actually receives from
 * POST /api/auth/email-otp/request. These are the guarantees that matter for
 * the two incidents above, because the route is what builds the response body.
 */
describe("email-otp request route (what the client receives)", () => {
  const ENDPOINT = "http://localhost/api/auth/email-otp/request";

  function post(email: string) {
    return new Request(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.7" },
      body: JSON.stringify({ email, role: "CITIZEN" }),
    });
  }

  beforeEach(() => {
    sendEmailMock.mockClear();
    sendEmailMock.mockImplementation(async () => {});
    setEnv({ JWT_SECRET: "test-secret-at-least-32-chars-long-xxx" });
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("production: response body contains no code, even with EMAIL_DEV_BYPASS=true", async () => {
    setEnv({ NODE_ENV: "production", EMAIL_DEV_BYPASS: "true" });

    const res = await requestOtp(post("new.user@example.com"));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body).not.toHaveProperty("devCode");
    expect(JSON.stringify(body)).not.toMatch(/\b\d{6}\b/);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);
  });

  it("production: email failure returns 502 with the provider message in the body", async () => {
    setEnv({ NODE_ENV: "production", EMAIL_DEV_BYPASS: undefined });
    sendEmailMock.mockImplementation(async () => {
      throw new Error("Resend sandbox: can only send to account owner");
    });

    const res = await requestOtp(post("new.user@example.com"));
    const body = await res.json();

    expect(res.status).toBe(502);
    expect(body.error).toBe("send_failed");
    expect(body.providerError).toContain("sandbox");
    expect(body).not.toHaveProperty("devCode");
  });
});
