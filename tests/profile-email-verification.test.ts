import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Regression: an account's email (its login identifier) must not change
 * without approval from the CURRENT mailbox and proof of the NEW one.
 */

const m = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  userFindUniqueOrThrow: vi.fn(),
  sendEmailOtp: vi.fn(),
  verifyEmailOtp: vi.fn(),
}));

vi.mock("@/lib/session-server", () => ({
  requireSession: vi.fn(async () => ({ id: "user_1", role: "CITIZEN" })),
}));
vi.mock("@/lib/rate-limit", () => ({
  enforceRateLimit: vi.fn(async () => null),
}));
vi.mock("@/lib/audit", () => ({
  audit: vi.fn(async () => {}),
}));
vi.mock("@/lib/email-otp", () => ({
  sendEmailOtp: m.sendEmailOtp,
  verifyEmailOtp: m.verifyEmailOtp,
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: m.userFindUnique,
      update: m.userUpdate,
      findUniqueOrThrow: m.userFindUniqueOrThrow,
    },
  },
}));

import { PATCH, PUT } from "@/app/api/user/profile/route";

const CURRENT = { name: "Ahmad", email: "owner@example.com", phone: null, language: "ar" };

function req(method: "PATCH" | "PUT", body: unknown) {
  return new Request("http://localhost/api/user/profile", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as Parameters<typeof PATCH>[0];
}

describe("profile email change is verified", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.userFindUnique.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      if (where.email) return null; // new address is free
      return { ...CURRENT, id: "user_1" };
    });
    m.userUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "user_1", name: CURRENT.name, phone: null, language: "ar", email: data.email ?? CURRENT.email,
    }));
    m.userFindUniqueOrThrow.mockResolvedValue({ id: "user_1", name: CURRENT.name, phone: null, language: "ar", email: CURRENT.email });
    m.sendEmailOtp.mockResolvedValue({ ok: true });
    m.verifyEmailOtp.mockResolvedValue({ ok: false, error: "wrong_code" });
  });

  const CUR_KEY = (to: string) => `email-change-current:user_1:${to}`;
  const NEW_KEY = (to: string) => `email-change-new:user_1:${to}`;
  /** Accepts only the given code per challenge key. */
  const codes = (valid: Record<string, string>) =>
    m.verifyEmailOtp.mockImplementation(async (key: string, code: string) =>
      valid[key] === code ? { ok: true, email: key } : { ok: false, error: "wrong_code" },
    );

  it("PATCH with a NEW email sends codes to BOTH addresses and does NOT change the email", async () => {
    const res = await PATCH(req("PATCH", { email: "attacker@example.com", name: "Ahmad" }));
    const body = await res.json();

    expect(res.status).toBe(202);
    expect(body.verificationSent).toBe(true);
    expect(body.currentCodeRequired).toBe(true);
    expect(m.sendEmailOtp.mock.calls.map((c) => [c[0], c[1].purpose.key])).toEqual([
      ["owner@example.com", CUR_KEY("attacker@example.com")],
      ["attacker@example.com", NEW_KEY("attacker@example.com")],
    ]);
    // The owner is told which address is being requested.
    expect(m.sendEmailOtp.mock.calls[0][1].purpose.message).toContain("attacker@example.com");
    // The email column must never be written by PATCH.
    for (const call of m.userUpdate.mock.calls) {
      expect(call[0].data).not.toHaveProperty("email");
    }
  });

  it("PATCH with the SAME email (different case) is a no-op for email", async () => {
    const res = await PATCH(req("PATCH", { email: "OWNER@example.com", name: "Ahmad Ali" }));
    expect(res.status).toBe(200);
    expect(m.sendEmailOtp).not.toHaveBeenCalled();
  });

  it("PATCH refuses an email already used by another account", async () => {
    m.userFindUnique.mockImplementation(async ({ where }: { where: Record<string, unknown> }) => {
      if (where.email) return { id: "someone_else" };
      return { ...CURRENT, id: "user_1" };
    });
    const res = await PATCH(req("PATCH", { email: "taken@example.com" }));
    expect(res.status).toBe(409);
    expect(m.sendEmailOtp).not.toHaveBeenCalled();
  });

  it("PUT with only the new-address code is refused (stolen session)", async () => {
    codes({ [NEW_KEY("attacker@example.com")]: "482917" });
    const res = await PUT(req("PUT", { email: "attacker@example.com", code: "482917" }));

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("current_code_required");
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it("PUT with a wrong current-address code leaves the email unchanged", async () => {
    codes({ [NEW_KEY("attacker@example.com")]: "482917" });
    const res = await PUT(req("PUT", { email: "attacker@example.com", code: "482917", currentCode: "000000" }));

    expect(res.status).toBe(400);
    expect(m.userUpdate).not.toHaveBeenCalled();
    // The new-address code is never consumed without the owner's approval.
    expect(m.verifyEmailOtp).toHaveBeenCalledTimes(1);
  });

  it("PUT with a wrong new-address code leaves the email unchanged", async () => {
    codes({ [CUR_KEY("new@example.com")]: "111111" });
    const res = await PUT(req("PUT", { email: "new@example.com", code: "123456", currentCode: "111111" }));

    expect(res.status).toBe(400);
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it("PUT with both correct codes applies the new (normalized) email", async () => {
    codes({ [CUR_KEY("new@example.com")]: "111111", [NEW_KEY("new@example.com")]: "482917" });
    const res = await PUT(req("PUT", { email: "New@Example.com", code: "482917", currentCode: "111111" }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(m.userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { email: "new@example.com" } }),
    );
    expect(body.user.email).toBe("new@example.com");
  });

  it("PATCH refuses to clear the email (would make the account unreachable)", async () => {
    const res = await PATCH(req("PATCH", { email: null, name: "Ahmad" }));
    expect(res.status).toBe(400);
    expect(m.userUpdate).not.toHaveBeenCalled();
  });
});
