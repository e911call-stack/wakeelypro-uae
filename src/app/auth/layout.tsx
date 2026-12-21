import { MaintenanceGate } from "@/components/maintenance-gate";

/**
 * Auth pages layout (/auth/login, /auth/register, /auth/verify).
 *
 * During maintenance mode, non-admin users are redirected to /maintenance
 * so they can't log in or register. Admins pass through so they can
 * still log in to disable maintenance.
 */
export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await MaintenanceGate();
  return <>{children}</>;
}
