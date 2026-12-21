import { cookies } from "next/headers";
import { requireAdmin, getUserPermissions } from "@/lib/session-server";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { LocaleProvider } from "@/lib/locale-provider";

/**
 * Server-side auth gate for the entire /admin/* tree.
 *
 * requireAdmin() re-reads User.role from the DB on every request, so:
 *   - Stale JWTs (e.g. a CITIZEN token after a downgrade) are rejected.
 *   - Revoked sessions (revokedAt set) are rejected.
 *   - sessionVersion mismatch (role change forces re-login) is rejected.
 *
 * This layout wraps every page under /admin — including the existing
 * /admin/knowledge, /admin/questions, /admin/services, /admin/procedures,
 * /admin/ai-audit pages, which now inherit the sidebar nav + RTL chrome
 * automatically.
 *
 * Phase 12 RBAC: we also load the user's effective permission set here so
 * the sidebar can hide nav items the user lacks permission for. The set
 * is cached per-request (see loadEffectivePermissions) so this is one
 * extra DB query per layout render, not one per nav item.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Auth — fresh role check. Redirects on failure.
  const { session } = await requireAdmin();

  // Load the user's effective permission set for sidebar filtering.
  // SUPER_ADMIN gets all permissions; everyone else gets their role's
  // defaults + individual overrides.
  const { staffRole, permissions } = await getUserPermissions(session.id);

  // Resolve locale from the NEXT_LOCALE cookie (mirrors the public site).
  let locale: "ar" | "en" = "ar";
  try {
    const c = await cookies();
    const raw = c.get("NEXT_LOCALE")?.value;
    if (raw === "ar" || raw === "en") locale = raw;
  } catch {
    // cookies() can throw during static generation — default to ar.
  }

  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <LocaleProvider>
      <div dir={dir} className="flex min-h-screen bg-ink-50">
        <AdminSidebar
          user={{ name: session.name, email: session.email ?? "" }}
          staffRole={staffRole}
          permissions={permissions}
        />
        <main className="flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>
    </LocaleProvider>
  );
}
