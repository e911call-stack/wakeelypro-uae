import { redirect } from "next/navigation";

/**
 * Old lawyer dashboard — redirected to the new Attorney Workspace.
 * The old page content has been replaced by /attorney/* which is a
 * complete professional workspace built in the Attorney Workspace phases.
 */
export default function LawyerDashboardPage() {
  redirect("/attorney");
}
