/**
 * Contact details for a service request, taken from the signed-in account.
 *
 * Accounts created without a phone number get a placeholder phone of the form
 * `email-<address>` (see auth-user.ts). That is not a real number, so it must
 * never be shown or sent as one.
 */
export const PLACEHOLDER_PHONE_PREFIX = "email-";

export function isPlaceholderPhone(phone: string | null | undefined): boolean {
  const p = (phone ?? "").trim();
  return p === "" || p.startsWith(PLACEHOLDER_PHONE_PREFIX);
}

export function contactFromAccount(u: { name: string | null; email: string | null; phone: string | null }) {
  return {
    name: u.name ?? "",
    email: u.email ?? "",
    phone: isPlaceholderPhone(u.phone) ? "" : (u.phone ?? "").trim(),
  };
}
