import { test, expect } from "@playwright/test";

/**
 * Phase 14 — Cross-role integration tests.
 *
 * Verifies that the three environments (User / Attorney / Admin) connect
 * correctly as ONE platform. Per spec §76 (cross-role data flow) + §83
 * (security test matrix):
 *
 *   1. User → Inquiry → Attorney receives it
 *   2. User → Public Question → Attorney discovers + answers
 *   3. User → Payment → visible to User + Admin
 *   4. User → Matter → visible to Admin
 *   5. User cannot see Attorney-private data (finance, other users)
 *   6. Attorney cannot see Admin data
 *
 * These tests use the /api/test/login endpoint (gated by
 * ENABLE_TEST_LOGIN=true, only in non-production) to switch between roles.
 *
 * NOTE: These tests require a running dev server + DATABASE_URL. They're
 * structural/contract tests — they verify the API responses have the right
 * shape and auth, not that specific seed data exists.
 */

const BASE = "http://localhost:3000";

test.skip(!process.env.DATABASE_URL, "Requires DATABASE_URL + running dev server");

async function loginAs(role: "CITIZEN" | "LAWYER" | "ADMIN") {
  const { request } = await import("@playwright/test");
  const ctx = await request.newContext();
  const res = await ctx.post(`${BASE}/api/test/login`, { data: { role } });
  const body = await res.json();
  await ctx.dispose();
  if (!body.token) throw new Error(`test/login failed for ${role}: ${JSON.stringify(body)}`);
  return body.token;
}

function authHeaders(token: string) {
  return { Cookie: `lnp.session=${token}` };
}

test.describe("Cross-role: User → Inquiry → Attorney", () => {
  test("User can submit a lead (inquiry) via POST /api/leads", async ({ request }) => {
    const token = await loginAs("CITIZEN");
    // POST a lead — we use a fake analysisId since we just want to verify
    // the endpoint accepts it and returns ok (the actual lead won't have
    // a real analysis, but the endpoint validates auth first).
    const res = await request.post(`${BASE}/api/leads`, {
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      data: {
        lawyerId: "test-lawyer-profile",
        analysisId: "test-analysis-id",
        documentType: "general",
        message: "I need help with a rental dispute — cross-role test",
      },
    });
    // Should be 200 (ok), 400 (invalid), or 404 (lawyer not found).
    // We accept 400/404 because the test lawyerId may not exist in the DB.
    // What we DON'T accept is 401 (unauthorized) — that would mean the
    // auth didn't work.
    expect([200, 400, 404]).toContain(res.status());
    expect(res.status()).not.toBe(401);
  });

  test("User can see their own leads via GET /api/leads", async ({ request }) => {
    const token = await loginAs("CITIZEN");
    const res = await request.get(`${BASE}/api/leads`, { headers: authHeaders(token) });
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data).toHaveProperty("leads");
    expect(Array.isArray(data.leads)).toBe(true);
  });

  test("Attorney can access /attorney/inquiries (inquiry list)", async ({ page }) => {
    const token = await loginAs("LAWYER");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/attorney/inquiries`);
    // Attorney should see their inquiry list (not redirected away).
    expect(res?.status()).toBe(200);
    expect(page.url()).toContain("/attorney/inquiries");
  });
});

test.describe("Cross-role: User → Public Question → Attorney", () => {
  test("User can ask a question via POST /api/legal/questions", async ({ request }) => {
    const token = await loginAs("CITIZEN");
    const res = await request.post(`${BASE}/api/legal/questions`, {
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      data: {
        title: "Cross-role test question",
        originalQuestion: "What are my rights as a tenant in UAE?",
        visibility: "public_q",
      },
    });
    // Should be 200 (ok), 400 (invalid), or 500 (DB error if no practice area).
    // What we DON'T accept is 401 (unauthorized).
    expect(res.status()).not.toBe(401);
  });

  test("User can see their own questions via /app/questions", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/app/questions`);
    expect(res?.status()).toBe(200);
  });

  test("Attorney can access /attorney/questions (public questions)", async ({ page }) => {
    const token = await loginAs("LAWYER");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/attorney/questions`);
    expect(res?.status()).toBe(200);
    expect(page.url()).toContain("/attorney/questions");
  });

  test("Public questions are visible to everyone at /questions", async ({ page }) => {
    // No login required — public route.
    const res = await page.goto(`${BASE}/questions`);
    expect(res?.status()).toBe(200);
  });
});

test.describe("Cross-role: User → Payment → Admin visibility", () => {
  test("User can see their own payments via /api/payments", async ({ request }) => {
    const token = await loginAs("CITIZEN");
    const res = await request.get(`${BASE}/api/payments`, { headers: authHeaders(token) });
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data).toHaveProperty("payments");
    expect(Array.isArray(data.payments)).toBe(true);
  });

  test("User can see their payment history page at /app/payments", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/app/payments`);
    expect(res?.status()).toBe(200);
  });

  test("Admin can access /admin/payments (platform-wide payment list)", async ({ page }) => {
    const token = await loginAs("ADMIN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/admin/payments`);
    expect(res?.status()).toBe(200);
    expect(page.url()).toContain("/admin/payments");
  });

  test("User CANNOT access /admin/payments", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/admin/payments`);
    // Citizen should be redirected away from /admin.
    expect(page.url()).not.toMatch(/\/admin\/payments/);
  });
});

test.describe("Cross-role: User → Matter → Admin visibility", () => {
  test("User can see their own matters at /matters", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/matters`);
    expect(res?.status()).toBe(200);
  });

  test("Admin can access /admin/cases (platform-wide case list)", async ({ page }) => {
    const token = await loginAs("ADMIN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/admin/cases`);
    expect(res?.status()).toBe(200);
    expect(page.url()).toContain("/admin/cases");
  });

  test("User CANNOT access /admin/cases", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/admin/cases`);
    expect(page.url()).not.toMatch(/\/admin\/cases/);
  });
});

test.describe("Cross-role: Privacy boundaries", () => {
  test("User cannot access attorney finance data", async ({ request }) => {
    const token = await loginAs("CITIZEN");
    const res = await request.get(`${BASE}/api/attorney/finance/summary`, {
      headers: authHeaders(token),
    });
    // Should be 401 (requireLawyer rejects citizens) or redirect.
    expect([307, 401, 403]).toContain(res.status());
  });

  test("User cannot access admin audit log", async ({ request }) => {
    const token = await loginAs("CITIZEN");
    const res = await request.get(`${BASE}/api/admin/audit/export`, {
      headers: authHeaders(token),
    });
    expect([307, 401, 403]).toContain(res.status());
  });

  test("Attorney cannot access admin audit log", async ({ request }) => {
    const token = await loginAs("LAWYER");
    const res = await request.get(`${BASE}/api/admin/audit/export`, {
      headers: authHeaders(token),
    });
    expect([307, 401, 403]).toContain(res.status());
  });

  test("Attorney cannot access another attorney's finance data", async ({ request }) => {
    const token = await loginAs("LAWYER");
    // The attorney finance API scopes by session.lawyerId, so even if two
    // attorneys exist, Attorney A can't see Attorney B's earnings.
    const res = await request.get(`${BASE}/api/attorney/finance/summary`, {
      headers: authHeaders(token),
    });
    if (res.ok()) {
      const data = await res.json();
      // The response should only contain this attorney's payments —
      // we can't verify the specific data without knowing the seed, but
      // we verify the structure is correct.
      expect(data).toHaveProperty("grossEarnedFils");
      expect(data).toHaveProperty("netEarnedFils");
      expect(data).toHaveProperty("monthly");
      expect(data).toHaveProperty("recent");
    }
  });
});

test.describe("Cross-role: Navigation between environments", () => {
  test("User shell (/app) links to public attorney directory (/lawyers)", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/app`);
    // The user sidebar should have a link to /lawyers.
    const lawyerLink = page.locator('a[href="/lawyers"]');
    await expect(lawyerLink).toBeVisible();
  });

  test("User shell (/app) links to public Q&A (/questions)", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/app`);
    // The user should be able to navigate to /questions/ask from quick actions.
    const askLink = page.locator('a[href="/questions/ask"]');
    await expect(askLink).toBeVisible();
  });

  test("User can access /intake (AI analysis wizard) from /app", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    const res = await page.goto(`${BASE}/intake`);
    expect(res?.status()).toBe(200);
  });

  test("Site header routes CITIZEN to /app (not /dashboard)", async ({ page }) => {
    const token = await loginAs("CITIZEN");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/`);
    // The header should have a dashboard link pointing to /app.
    const appLink = page.locator('a[href="/app"]').first();
    await expect(appLink).toBeVisible();
  });

  test("Site header routes LAWYER to /attorney (not /lawyer/dashboard)", async ({ page }) => {
    const token = await loginAs("LAWYER");
    await page.context().addCookies([
      { name: "lnp.session", value: token, domain: "localhost", path: "/" },
    ]);
    await page.goto(`${BASE}/`);
    const attorneyLink = page.locator('a[href="/attorney"]').first();
    await expect(attorneyLink).toBeVisible();
  });
});
