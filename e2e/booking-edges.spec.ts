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

test.describe("Booking edge cases", () => {
  test("Double booking the same slot returns 409", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");
    const slot = await futureSlot(ctx);

    // First booking — should succeed
    const firstRes = await ctx.request.post(`${BASE}/api/appointments`, {
      data: {
        lawyerProfileId: LAWYER_PROFILE_ID,
        startAt: slot.start,
        endAt: slot.end,
        matterType: "labor",
        city: "Dubai",
        urgency: "low",
        budget: 50,
        description: "First booking",
      },
    });
    if (firstRes.status() !== 200) {
      const body = await firstRes.text();
      console.error(`[test] first booking failed: ${firstRes.status()} ${body}`);
    }
    expect(firstRes.status()).toBe(200);
    const _firstId = (await firstRes.json()).appointmentId;

    // Second booking, same slot — should fail with 409
    const secondRes = await ctx.request.post(`${BASE}/api/appointments`, {
      data: {
        lawyerProfileId: LAWYER_PROFILE_ID,
        startAt: slot.start,
        endAt: slot.end,
        matterType: "rental",
        city: "Sharjah",
        urgency: "high",
        budget: 200,
        description: "Duplicate booking attempt",
      },
    });
    expect(secondRes.status()).toBe(409);
    const secondData = await secondRes.json();
    expect(secondData.error).toBe("slot_taken");

    await ctx.close();
  });

  test("Non-admin cannot verify payment (403)", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");
    const slot = await futureSlot(ctx);

    const bookRes = await ctx.request.post(`${BASE}/api/appointments`, {
      data: {
        lawyerProfileId: LAWYER_PROFILE_ID,
        startAt: slot.start,
        endAt: slot.end,
        matterType: "consumer",
        city: "Al Ain",
        urgency: "medium",
        budget: 75,
        description: "Forbidden verify test",
      },
    });
    if (bookRes.status() !== 200) {
      const body = await bookRes.text();
      console.error(`[test] booking failed: ${bookRes.status()} ${body}`);
    }
    expect(bookRes.status()).toBe(200);
    const bookData = await bookRes.json();

    // Citizen tries to verify payment → rejected (permission guard redirects
    // non-admins; don't follow it so we can assert on the guard response)
    const verifyRes = await ctx.request.post(
      `${BASE}/api/admin/appointments/${bookData.appointmentId}/verify-payment`,
      {
        data: { reason: "E2E citizen attempt must be rejected by the guard" },
        maxRedirects: 0,
      },
    );
    expect([302, 307, 308, 403]).toContain(verifyRes.status());

    await ctx.close();
  });

  test("Booking a past slot returns 400", async ({ browser }) => {
    const ctx = await loginAs(browser, "CITIZEN");

    const pastStart = new Date(Date.now() - 3600_000).toISOString(); // 1 hour ago
    const pastEnd = new Date(Date.now() - 1800_000).toISOString(); // 30 min ago

    const res = await ctx.request.post(`${BASE}/api/appointments`, {
      data: {
        lawyerProfileId: LAWYER_PROFILE_ID,
        startAt: pastStart,
        endAt: pastEnd,
        description: "Should be rejected",
      },
    });
    expect(res.status()).toBe(400);
    const data = await res.json();
    expect(data.error).toBe("past_slot");

    await ctx.close();
  });
});
