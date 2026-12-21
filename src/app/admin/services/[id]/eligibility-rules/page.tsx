import { requireRole } from "@/lib/session-server";
import EligibilityRulesClient from "./eligibility-rules-client";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EligibilityRulesPage({ params }: PageProps) {
  await requireRole("ADMIN");
  const { id } = await params;
  return <EligibilityRulesClient serviceId={id} />;
}
