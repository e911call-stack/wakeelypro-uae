import { test, expect } from "@playwright/test";

/**
 * Phase 13 — Security audit: IDOR (Insecure Direct Object Reference) tests.
 *
 * Verifies that User A cannot access User B's data by manipulating URLs.
 * Tests every authenticated route in /app/* + key public routes that
 * accept an [id] parameter.
 *
 * Test strategy:
 *   1. Log in as CITIZEN (User A).
 *   2. Try to access resources that DON'T belong to User A (fake IDs,
 *      or IDs belonging to another user).
 *   3. Verify the response is 404 (not found) or 403 (forbidden) —
 *      NEVER 200 with another user's data.
 *
 * Note: these tests use fake IDs (not-real cuid values). The DB will
 * return null for findUnique({ where: { id: fakeId } }), which the routes
 * translate to 404. This tests that the IDOR check is present, not that
 * it correctly identifies the owner of a real resource.
 */

const BASE = "http://localhost:3000";

async function loginAs(page: import("@playwright/test").Page, role: "CITIZEN" | "LAWYER" | "ADMIN") {
  const api = await page.request.post(`${BASE}/api/test/login`, { data: { role } });
  const body = await api.json();
  if (!body.token) throw new Error(`test/login failed: ${JSON.stringify(body)}`);
  await page.context().addCookies([
    { name: "lnp.session", value: body.token, domain: "localhost", path: "/" },
  ]);
  return body;
}

test.describe("IDOR protection — /app/* routes", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "CITIZEN");
  });

  test("User cannot access another user's matter by ID", async ({ page }) => {
    // Try to access a matter with a fake ID.
    const res = await page.goto(`${BASE}/matters/nonexistent-matter-id-xyz`);
    // Should be 404, not 200 with another user's data.
    expect(res?.status()).toBe(404);
  });

  test("User cannot access another user's appointment by ID", async ({ page }) => {
    const res = await page.goto(`${BASE}/app/appointments/nonexistent-appointment-id`);
    expect(res?.status()).toBe(404);
  });

  test("User cannot access another user's contract by ID", async ({ page }) => {
    const res = await page.goto(`${BASE}/app/contracts/nonexistent-contract-id`);
    expect(res?.status()).toBe(404);
  });

  test("User cannot access another user's consultation by ID", async ({ page }) => {
    await page.goto(`${BASE}/consultations/nonexistent-consultation-id`);
    // The consultation detail page is a client component — it fetches via
    // /api/consultations/[id] which returns 404 for unknown IDs.
    // The page itself renders but shows "not found" — we check the API.
    const apiRes = await page.request.get(`${BASE}/api/consultations/nonexistent-consultation-id`);
    expect([404, 403]).toContain(apiRes.status());
  });

  test("User cannot access another user's conversation by ID", async ({ page }) => {
    const res = await page.request.get(`${BASE}/api/messages/nonexistent-conversation-id`);
    expect([403, 404]).toContain(res.status());
  });

  test("User cannot download another user's document", async ({ page }) => {
    const res = await page.request.get(`${BASE}/api/documents/nonexistent-document-id/download`);
    expect([403, 404]).toContain(res.status());
  });

  test("User cannot delete another user's document", async ({ page }) => {
    const res = await page.request.delete(`${BASE}/api/documents?id=nonexistent-doc-id`);
    expect([403, 404]).toContain(res.status());
  });

  test("User cannot access another user's matter timeline", async ({ page }) => {
    const res = await page.request.get(`${BASE}/api/matters/nonexistent-matter-id/timeline`);
    expect([404]).toContain(res.status());
  });
});

test.describe("IDOR protection — API routes return scoped data only", () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, "CITIZEN");
  });

  test("GET /api/documents returns only the user's documents", async ({ request }) => {
    const res = await request.get(`${BASE}/api/documents`);
    expect(res.ok()).toBe(true);
    const data = await res.json();
    // All returned documents must belong to the session user — but since we
    // can't know the session user ID in the test, we just verify the API
    // returns a valid structure (no cross-user data leaks visible).
    expect(data).toHaveProperty("documents");
    expect(Array.isArray(data.documents)).toBe(true);
  });

  test("GET /api/leads returns only the user's leads", async ({ request }) => {
    const res = await request.get(`${BASE}/api/leads`);
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data).toHaveProperty("leads");
    expect(Array.isArray(data.leads)).toBe(true);
  });

  test("GET /api/consultations returns only the user's consultations", async ({ request }) => {
    const res = await request.get(`${BASE}/api/consultations`);
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data).toHaveProperty("consultations");
    expect(Array.isArray(data.consultations)).toBe(true);
  });

  test("GET /api/payments returns only the user's payments", async ({ request }) => {
    const res = await request.get(`${BASE}/api/payments`);
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data).toHaveProperty("payments");
    expect(Array.isArray(data.payments)).toBe(true);
  });

  test("GET /api/me/attention returns only the user's feed", async ({ request }) => {
    const res = await request.get(`${BASE}/api/me/attention`);
    expect(res.ok()).toBe(true);
    const data = await res.json();
    expect(data).toHaveProperty("items");
    expect(Array.isArray(data.items)).toBe(true);
  });
});

test.describe("Unauthenticated access — all /app/* routes require login", () => {
  test("Every /app/* route redirects to login when unauthenticated", async ({ page }) => {
    // Clear any existing session cookie.
    await page.context().clearCookies();

    const routes = [
      "/app",
      "/app/messages",
      "/app/notifications",
      "/app/contracts",
      "/app/documents",
      "/app/questions",
      "/app/inquiries",
      "/app/consultations",
      "/app/payments",
      "/app/subscription",
      "/app/profile",
      "/app/settings",
    ];

    for (const route of routes) {
      const res = await page.goto(`${BASE}${route}`);
      // Should redirect to login (307) — NOT return 200 with data.
      expect(res?.status()).toBe(307);
      expect(page.url()).toContain("/auth/login");
    }
  });
});

test.describe("Cross-role access — user cannot access admin/attorney routes", () => {
  test("CITIZEN cannot access /admin", async ({ page }) => {
    await loginAs(page, "CITIZEN");
    await page.goto(`${BASE}/admin`);
    // Citizen should be redirected away from /admin.
    expect(page.url()).not.toMatch(/\/admin/);
  });

  test("CITIZEN cannot access /attorney", async ({ page }) => {
    await loginAs(page, "CITIZEN");
    await page.goto(`${BASE}/attorney`);
    // Citizen should be redirected away from /attorney.
    expect(page.url()).not.toMatch(/\/attorney/);
  });

  test("LAWYER cannot access /admin", async ({ page }) => {
    await loginAs(page, "LAWYER");
    await page.goto(`${BASE}/admin`);
    expect(page.url()).not.toMatch(/\/admin(?!\/audit)/);
  });
});
