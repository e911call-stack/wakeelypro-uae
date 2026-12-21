import { cookies } from "next/headers";
import { requireSession } from "@/lib/session-server";
import { UserSidebar } from "@/components/user/user-sidebar";
import { LocaleProvider } from "@/lib/locale-provider";

/**
 * User Legal Command Center layout.
 *
 * Auth-gates the entire /app/* tree. Any authenticated user (CITIZEN, LAWYER,
 * or ADMIN) can access the shell — the role-specific dashboards (/attorney,
 * /admin) have their own layouts. This is intentional: an attorney or admin
 * who wants to use WakeelyPro as a citizen (e.g. to analyze their own
 * documents) can do so.
 *
 * Mirrors the /admin/layout.tsx and /attorney/layout.tsx pattern:
 *   - Loads the session (fresh role check via requireSession)
 *   - Resolves locale from the NEXT_LOCALE cookie (mirrors public site)
 *   - Renders the UserSidebar + main content area
 *   - RTL/LTR aware
 *
 * Note: MaintenanceGate is NOT called here (it's already called in
 * /dashboard/layout.tsx). /app has its own layout, so we'd need to add it
 * separately — but since /dashboard will be redirected to /app, the gate
 * belongs here instead. TODO: move MaintenanceGate call to this layout
 * and remove it from /dashboard/layout.tsx after the redirect is in place.
 */

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Auth — redirects to /auth/login if no session.
  const session = await requireSession();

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
        <UserSidebar
          user={{ name: session.name, email: session.email ?? "" }}
        />
        <main className="flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>
    </LocaleProvider>
  );
}
