import { test, expect } from "@playwright/test";

const BASE = "http://localhost:3000";
const LAWYER_PROFILE_ID = "e2e-lawyer-profile";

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

/** Log in as a given role and return a BrowserContext with the session cookie. */
async function loginAs(browser: any, role: "CITIZEN" | "LAWYER" | "ADMIN") {
  const { request } = await import("@playwright/test");
  const api = await request.newContext();
  const res = await api.post(`${BASE}/api/test/login`, { data: { role } });
  const body = await res.json();
  await api.dispose();
  const ctx = await browser.newContext();
  await ctx.addCookies([
    { name: "lnp.session", value: body.token, domain: "localhost", path: "/" },
  ]);
  return ctx;
}

test.describe("Booking happy path", () => {
  let appointmentId: string;
  let paymentRef: string;

  test("1. Citizen books an appointment via API", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");
    const slot = await futureSlot(ctx);

    const bookRes = await ctx.request.post(`${BASE}/api/appointments`, {
      data: {
        lawyerProfileId: LAWYER_PROFILE_ID,
        startAt: slot.start,
        endAt: slot.end,
        matterType: "labor",
        city: "Dubai",
        urgency: "medium",
        budget: 100,
        description: "E2E booking happy path",
      },
    });

    // Debug: log on failure
    if (bookRes.status() !== 200) {
      const body = await bookRes.text();
      console.error(`[test] booking failed: ${bookRes.status()} ${body}`);
    }
    expect(bookRes.status()).toBe(200);
    const bookData = await bookRes.json();

    expect(bookData.appointmentId).toBeTruthy();
    expect(bookData.paymentRef).toMatch(/^PAY-/);
    expect(bookData.amount).toBeGreaterThan(0);
    expect(bookData.status).toBe("PENDING_PAYMENT");

    appointmentId = bookData.appointmentId;
    paymentRef = bookData.paymentRef;
    await ctx.close();
  });

  test("2. Admin verifies payment and assigns lawyer", async ({ browser }) => {
    expect(appointmentId).toBeTruthy();
    const ctx = await loginAs(browser, "ADMIN");

    // 2a. Find pending appointment
    const pendingRes = await ctx.request.get(`${BASE}/api/admin/appointments/pending`);
    expect(pendingRes.status()).toBe(200);
    const pendingData = await pendingRes.json();
    const appt = pendingData.appointments?.find((a: any) => a.id === appointmentId);
    expect(appt).toBeDefined();
    expect(appt.status).toBe("PENDING_PAYMENT");

    // 2b. Verify payment → PAID (reason is mandatory — manual reconciliation
    // paper trail; the e2e admin has the payments:verify permission)
    const verifyRes = await ctx.request.post(
      `${BASE}/api/admin/appointments/${appointmentId}/verify-payment`,
      { data: { reason: "E2E manual Payment reconciliation confirmed in dashboard" } },
    );
    expect(verifyRes.status()).toBe(200);
    const verifyData = await verifyRes.json();
    expect(verifyData.status).toBe("PAID");

    // 2c. Assign lawyer → CONFIRMED
    const assignRes = await ctx.request.post(
      `${BASE}/api/admin/appointments/${appointmentId}/assign`,
      { data: { lawyerProfileId: LAWYER_PROFILE_ID } },
    );
    expect(assignRes.status()).toBe(200);
    const assignData = await assignRes.json();
    expect(assignData.status).toBe("CONFIRMED");

    await ctx.close();
  });

  test("3. Lawyer cannot complete a future appointment (409)", async ({ browser }) => {
    expect(appointmentId).toBeTruthy();
    const ctx = await loginAs(browser, "LAWYER");

    // The booked slot is in the future — completing it before its start
    // time is rejected; the appointment can only be completed once started.
    const completeRes = await ctx.request.post(
      `${BASE}/api/appointments/${appointmentId}/complete`,
      { data: { attorneyNotes: "E2E test completed — all good." } },
    );
    expect(completeRes.status()).toBe(409);
    const completeData = await completeRes.json();
    expect(completeData.error).toBe("appointment_not_started");

    await ctx.close();
  });

  test("4. Final status is CONFIRMED", async ({ browser }) => {
    expect(appointmentId).toBeTruthy();
    const ctx = await loginAs(browser, "CITIZEN");

    const getRes = await ctx.request.get(`${BASE}/api/appointments/${appointmentId}`);
    expect(getRes.status()).toBe(200);
    const getData = await getRes.json();
    expect(getData.status).toBe("CONFIRMED");
    expect(getData.paymentRef).toBe(paymentRef);

    await ctx.close();
  });
});
