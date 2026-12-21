import "server-only";
import { redirect } from "next/navigation";
import { verifySession } from "@/lib/auth";
import { getMaintenanceMessage } from "@/lib/admin/settings";

/**
 * Maintenance-mode gate for server components.
 *
 * Drop this at the top of any layout that should be hidden during
 * maintenance mode. Non-admin users are redirected to /maintenance;
 * admins see the normal page (so they can still access the admin
 * panel to disable maintenance).
 *
 * Usage in a server-component layout:
 *   import { MaintenanceGate } from "@/components/maintenance-gate";
 *   export default async function Layout({ children }) {
 *     await MaintenanceGate();
 *     return <>{children}</>;
 *   }
 *
 * The gate is a no-op in non-production (maintenance_mode is checked
 * via isFeatureEnabled, which honors enabledProd in prod + enabled
 * in dev). Admins always pass.
 */
export async function MaintenanceGate(): Promise<void> {
  try {
    // Skip if maintenance mode is off.
    const message = await getMaintenanceMessage();
    if (!message) return;

    // Maintenance is on — check if the user is an admin. Admins always
    // pass so they can access /admin to disable maintenance.
    const session = await verifySession();
    if (session?.role === "ADMIN") return;

    // Non-admin (or unauthenticated) — redirect to the maintenance page.
    redirect("/maintenance");
  } catch {
    // If anything fails (DB unreachable, flag missing), fail open so the
    // site doesn't go down hard. Admin can investigate via /admin.
    return;
  }
}
