import { describe, it, expect, vi, beforeEach } from "vitest";
import { z } from "zod";

/** A purpose-bound code must be stored apart from login codes. */

const m = vi.hoisted(() => ({ create: vi.fn(), send: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ prisma: { otpChallenge: { create: m.create } } }));
vi.mock("@/lib/email", () => ({ sendEmail: m.send }));

import { sendEmailOtp } from "@/lib/email-otp";

describe("purpose-bound email codes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("stores under the purpose key, which no login request can name", async () => {
    const key = "email-change-current:user_1:new@example.com";
    await sendEmailOtp("owner@example.com", { purpose: { key, subject: "s", message: "<b>to x</b>" } });

    expect(m.create.mock.calls[0][0].data.email).toBe(key);
    expect(z.string().email().safeParse(key).success).toBe(false);
    expect(m.send.mock.calls[0][0].to).toBe("owner@example.com");
    expect(m.send.mock.calls[0][0].html).toContain("&lt;b&gt;to x&lt;/b&gt;");
  });

  it("login codes are still stored under the address itself", async () => {
    await sendEmailOtp("Owner@Example.com");
    expect(m.create.mock.calls[0][0].data.email).toBe("owner@example.com");
  });
});
