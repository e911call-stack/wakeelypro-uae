import { redirect } from "next/navigation";

/**
 * The automatic "find the right lawyer" matcher was removed for Bar
 * Association compliance: the platform does not recommend or match lawyers.
 * Users browse the neutral directory and choose whom to contact themselves.
 */
export default function FindLawyerPage() {
  redirect("/lawyers");
}
