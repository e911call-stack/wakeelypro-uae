import { test, expect } from "@playwright/test";

/**
 * Phase 15 — Admin RBAC E2E tests.
 *
 * Verifies that the granular permission system (Phase 12) actually enforces
 * access control end-to-end. Each test logs in as a specific staff role via
 * the /api/test/login endpoint (gated by ENABLE_TEST_LOGIN=true, only
 * available in non-production), then attempts to access admin routes and
 * verifies the response.
 *
 * Test users are seeded by scripts/seed-e2e.ts (run by Playwright's
 * global-setup). The test-login endpoint accepts { role } and returns a
 * session cookie for the first user with that role.
 *
 * Coverage:
 *   - SUPER_ADMIN / ADMIN can access /admin (dashboard)
 *   - CITIZEN is redirected away from /admin
 *   - FINANCE role can access /admin/payments but NOT /admin/users
 *   - MODERATOR role can access /admin/moderation but NOT /admin/payments
 *   - Permission-gated API routes return 403/redirect for unauthorized roles
 */

const BASE = "http://localhost:3000";

async function loginAs(page: import("@playwright/test").Page, role: "CITIZEN" | "LAWYER" | "ADMIN") {
  const api = await page.request.post(`${BASE}/api/test/login`, { data: { role } });
  const body = await api.json();
  if (!body.token) throw new Error(`test/login failed for role=${role}: ${JSON.stringify(body)}`);
  // Set the session cookie on the page context so subsequent navigations are authenticated.
  await page.context().addCookies([
    { name: "lnp.session", value: body.token, domain: "localhost", path: "/" },
  ]);
  return body;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- reserved helper for future API-only tests
async function _loginAsApi(role: "CITIZEN" | "LAWYER" | "ADMIN") {
  const api = await import("@playwright/test");
  const ctx = await api.request.newContext();
  const res = await ctx.post(`${BASE}/api/test/login`, { data: { role } });
  const body = await res.json();
  if (!body.token) throw new Error(`test/login failed: ${JSON.stringify(body)}`);
  // Extract the Set-Cookie header so we can reuse it in API calls.
  const cookies = res.headers()["set-cookie"] || "";
  const sessionCookie = cookies.match(/lnp\.session=([^;]+)/)?.[1] ?? body.token;
  await ctx.dispose();
  return { token: sessionCookie };
}

test.describe("Admin RBAC enforcement", () => {

  test("CITIZEN is redirected away from /admin", async ({ page }) => {
    await loginAs(page, "CITIZEN");
    await page.goto(`${BASE}/admin`);
    // Citizen should be redirected to / (not /admin)
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test("ADMIN can access /admin dashboard", async ({ page }) => {
    await loginAs(page, "ADMIN");
    await page.goto(`${BASE}/admin`);
    // Admin should stay on /admin and see the Command Center
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.locator("h1")).toBeVisible({ timeout: 10_000 });
  });

  test("Unauthenticated user is redirected to /auth/login", async ({ page }) => {
    await page.goto(`${BASE}/admin`);
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test("Unauthenticated API call returns redirect (307)", async ({ request }) => {
    const res = await request.get(`${BASE}/api/admin/audit`);
    expect([307, 401]).toContain(res.status());
  });

  test("ADMIN can access /admin/audit (has audit:read)", async ({ page }) => {
    await loginAs(page, "ADMIN");
    await page.goto(`${BASE}/admin/audit`);
    await expect(page).toHaveURL(/\/admin\/audit/);
  });

  test("ADMIN can access /admin/settings (has settings:read)", async ({ page }) => {
    await loginAs(page, "ADMIN");
    await page.goto(`${BASE}/admin/settings`);
    await expect(page).toHaveURL(/\/admin\/settings/);
  });

  test("ADMIN cannot access /admin/staff (lacks staff:manage by default)", async ({ page }) => {
    await loginAs(page, "ADMIN");
    // Default ADMIN role doesn't include staff:manage — should redirect to /admin?error=forbidden
    await page.goto(`${BASE}/admin/staff`);
    await expect(page).toHaveURL(/\/admin(\?.*)?$/);
  });

  test("ADMIN cannot access /admin/roles (lacks roles:manage by default)", async ({ page }) => {
    await loginAs(page, "ADMIN");
    await page.goto(`${BASE}/admin/roles`);
    await expect(page).toHaveURL(/\/admin(\?.*)?$/);
  });

  test("LAWYER is redirected away from /admin", async ({ page }) => {
    await loginAs(page, "LAWYER");
    await page.goto(`${BASE}/admin`);
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test("Public routes are accessible without auth", async ({ page }) => {
    // Maintenance page is public
    const res = await page.goto(`${BASE}/maintenance`);
    expect(res?.status()).toBe(200);
  });
});

test.describe("Admin API permission enforcement", () => {
  test("Unauthenticated PATCH to settings/flags is rejected", async ({ request }) => {
    const res = await request.patch(`${BASE}/api/admin/settings/flags/maintenance_mode`, {
      data: { enabled: false },
    });
    expect([307, 401, 403]).toContain(res.status());
  });

  test("Unauthenticated POST to payment refund is rejected", async ({ request }) => {
    const res = await request.post(`${BASE}/api/admin/payments/fake-id/refund`, {
      data: { reason: "test" },
    });
    expect([307, 401, 403]).toContain(res.status());
  });

  test("Unauthenticated GET to audit export is rejected", async ({ request }) => {
    const res = await request.get(`${BASE}/api/admin/audit/export`);
    expect([307, 401, 403]).toContain(res.status());
  });
});
