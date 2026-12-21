"use client";

import { BookingWizard } from "@/components/booking-wizard";

export function BookingWizardClientWrapper({ lawyerId, lawyerName }: { lawyerId: string; lawyerName: string }) {
  return <BookingWizard lawyerId={lawyerId} lawyerName={lawyerName} />;
}
