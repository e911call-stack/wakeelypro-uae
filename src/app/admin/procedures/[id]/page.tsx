import { requireRole } from "@/lib/session-server";
import ProcedureEditorClient from "./procedure-editor-client";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function ProcedureEditorPage({ params }: PageProps) {
  await requireRole("ADMIN");
  const { id } = await params;
  return <ProcedureEditorClient procedureId={id} />;
}
