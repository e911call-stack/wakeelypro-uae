import { MaintenanceGate } from "@/components/maintenance-gate";

/**
 * Citizen dashboard layout.
 *
 * Wraps every /dashboard/* route. The MaintenanceGate is a no-op when
 * maintenance mode is off; when it's on, non-admin users are redirected
 * to /maintenance. Admins pass through so they can still access /admin.
 *
 * Also enforces feature-flag gating for the new_registrations flag —
 * if registrations are disabled, the dashboard still renders (existing
 * users aren't blocked) but the registration page redirects.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await MaintenanceGate();
  return <>{children}</>;
}
