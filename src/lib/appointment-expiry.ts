import "server-only";
import { prisma } from "@/lib/db";

/**
 * Unpaid bookings hold the lawyer's time slot (the database rule
 * "no_overlapping_appointments" covers PENDING_PAYMENT). Without an expiry an
 * abandoned booking would block that slot forever.
 *
 * Payment is confirmed via the gateway callback or manually by an admin, so the window must
 * be long enough for an admin to verify a real payment. Default: 24 hours.
 * Override with the env var UNPAID_APPOINTMENT_EXPIRY_HOURS.
 */
export function unpaidExpiryMs(): number {
  const hours = Number(process.env.UNPAID_APPOINTMENT_EXPIRY_HOURS);
  const safe = Number.isFinite(hours) && hours > 0 ? hours : 24;
  return safe * 60 * 60 * 1000;
}

/**
 * Cancel PENDING_PAYMENT appointments that were created longer ago than the
 * expiry window, freeing their slots. Optionally limited to one lawyer (used
 * right before checking whether a slot is free). Only the appointment row is
 * changed; the payment row is left alone so an admin can still reconcile it.
 * Returns how many appointments were expired.
 */
export async function expireStaleUnpaidAppointments(lawyerProfileId?: string): Promise<number> {
  const cutoff = new Date(Date.now() - unpaidExpiryMs());
  const result = await prisma.appointment.updateMany({
    where: {
      status: "PENDING_PAYMENT",
      createdAt: { lt: cutoff },
      ...(lawyerProfileId ? { lawyerProfileId } : {}),
    },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  return result.count;
}
