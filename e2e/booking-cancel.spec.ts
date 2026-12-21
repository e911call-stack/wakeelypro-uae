import { test, expect } from "@playwright/test";

const BASE = "http://localhost:3000";
const LAWYER_PROFILE_ID = "e2e-lawyer-profile";
const CITIZEN2_ID = "e2e-citizen2-user";

/**
 * Pick a real slot from the seeded lawyer's availability (Sun–Thu 09:00–17:00
 * Asia/Dubai). Bookings must fall inside lawyer hours, on the 30-minute grid —
 * arbitrary future timestamps are rejected (400 outside_availability).
 */
async function futureSlot(ctx: any) {
  const from = new Date().toISOString();
  const to = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();
  const res = await ctx.request.get(
    `${BASE}/api/lawyers/${LAWYER_PROFILE_ID}/availability?from=${from}&to=${to}`,
  );
  expect(res.status()).toBe(200);
  const data = await res.json();
  const slots = data.slots ?? [];
  expect(slots.length).toBeGreaterThan(0);
  return slots[Math.floor(Math.random() * slots.length)] as { start: string; end: string };
}

async function loginAs(browser: any, role: "CITIZEN" | "LAWYER" | "ADMIN", userId?: string) {
  const { request } = await import("@playwright/test");
  const api = await request.newContext();
  const payload: Record<string, string> = { role };
  if (userId) payload.userId = userId;
  const res = await api.post(`${BASE}/api/test/login`, { data: payload });
  const body = await res.json();
  await api.dispose();
  const ctx = await browser.newContext();
  await ctx.addCookies([
    { name: "lnp.session", value: body.token, domain: "localhost", path: "/" },
  ]);
  return ctx;
}

async function createAppointment(ctx: any) {
  const slot = await futureSlot(ctx);
  const res = await ctx.request.post(`${BASE}/api/appointments`, {
    data: {
      lawyerProfileId: LAWYER_PROFILE_ID,
      startAt: slot.start,
      endAt: slot.end,
      matterType: "labor",
      city: "Dubai",
      urgency: "low",
      budget: 50,
      description: "Cancel test",
    },
  });
  if (res.status() !== 200) {
    const body = await res.text();
    console.error(`[test] create failed: ${res.status()} ${body}`);
  }
  expect(res.status()).toBe(200);
  return (await res.json()) as { appointmentId: string; paymentRef: string };
}

test.describe("Booking cancel", () => {
  test("Citizen cancels own PENDING_PAYMENT appointment", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");
    const { appointmentId } = await createAppointment(ctx);

    const cancelRes = await ctx.request.patch(`${BASE}/api/appointments/${appointmentId}`);
    expect(cancelRes.status()).toBe(200);
    const cancelData = await cancelRes.json();
    expect(cancelData.status).toBe("CANCELLED");

    // Verify via GET
    const getRes = await ctx.request.get(`${BASE}/api/appointments/${appointmentId}`);
    expect(getRes.status()).toBe(200);
    const getData = await getRes.json();
    expect(getData.status).toBe("CANCELLED");
    expect(getData.cancelledAt).toBeTruthy();

    await ctx.close();
  });

  test("Lawyer cancels assigned CONFIRMED appointment", async ({ browser }) => {
    // Citizen creates the booking
    const citizenCtx = await loginAs(browser, "CITIZEN");
    const { appointmentId } = await createAppointment(citizenCtx);
    await citizenCtx.close();

    // Admin verifies + assigns → CONFIRMED
    const adminCtx = await loginAs(browser, "ADMIN");
    await adminCtx.request.post(`${BASE}/api/admin/appointments/${appointmentId}/verify-payment`, {
      data: { reason: "E2E manual Payment reconciliation confirmed in dashboard" },
    });
    await adminCtx.request.post(`${BASE}/api/admin/appointments/${appointmentId}/assign`, {
      data: { lawyerProfileId: LAWYER_PROFILE_ID },
    });
    await adminCtx.close();

    // Lawyer cancels
    const lawyerCtx = await loginAs(browser, "LAWYER");
    const cancelRes = await lawyerCtx.request.patch(`${BASE}/api/appointments/${appointmentId}`);
    expect(cancelRes.status()).toBe(200);
    const cancelData = await cancelRes.json();
    expect(cancelData.status).toBe("CANCELLED");

    await lawyerCtx.close();
  });

  test("Non-owner cannot cancel", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");
    const { appointmentId } = await createAppointment(ctx);

    // Different citizen (different userId) tries to cancel
    const otherCtx = await loginAs(browser, "CITIZEN", CITIZEN2_ID);
    const cancelRes = await otherCtx.request.patch(`${BASE}/api/appointments/${appointmentId}`);
    expect(cancelRes.status()).toBe(403);
    await otherCtx.close();

    // Clean up: original owner cancels so slot is freed for next test
    const cancelOwnRes = await ctx.request.patch(`${BASE}/api/appointments/${appointmentId}`);
    expect(cancelOwnRes.status()).toBe(200);
    await ctx.close();
  });

  test("Already CANCELLED returns 400", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");
    const { appointmentId } = await createAppointment(ctx);

    // First cancel succeeds
    const firstRes = await ctx.request.patch(`${BASE}/api/appointments/${appointmentId}`);
    expect(firstRes.status()).toBe(200);

    // Second cancel fails
    const secondRes = await ctx.request.patch(`${BASE}/api/appointments/${appointmentId}`);
    expect(secondRes.status()).toBe(400);
    const secondData = await secondRes.json();
    expect(secondData.error).toBe("already_cancelled");

    await ctx.close();
  });
});
