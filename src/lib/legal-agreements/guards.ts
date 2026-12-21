/**
 * Pure policy checks for the signing flow. No database, no server-only
 * imports, so they are unit-tested directly (tests/legal-agreements-hardening).
 */

/** How long an email-OTP proof stays valid for the signing step. */
export const OTP_PROOF_TTL_MS = 15 * 60 * 1000;

/**
 * The OTP proves control of the signer's mailbox. It is deliberately NOT bound
 * to the IP address: mobile networks change IP between the code and the
 * signature, and sharing an IP would let a different person pass. The proof
 * is bound to the signer (purpose key) and expires quickly; the IP is still
 * recorded in the audit trail.
 */
export function isOtpProofFresh(
  signer: { otpVerifiedAt: Date | null },
  now: number = Date.now(),
): boolean {
  if (!signer.otpVerifiedAt) return false;
  return now - signer.otpVerifiedAt.getTime() < OTP_PROOF_TTL_MS;
}

/** Placeholder pepper that must never be used in production. */
export const DEV_PEPPER_FALLBACK = "dev-pepper-change-me";
export const JWT_SECRET_PLACEHOLDER = "please-change-me-to-a-32-char-or-longer-random-secret";

/**
 * Resolve the pepper for hashing signing tokens. In production a real secret
 * is required; the old silent fallback to a public string is refused.
 */
export function resolveSigningPepper(env: NodeJS.ProcessEnv): string {
  const secret = env.JWT_SECRET;
  const usable = typeof secret === "string" && secret.length >= 16 && secret !== JWT_SECRET_PLACEHOLDER;
  if (usable) return secret;
  if (env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set to a real secret: signing-token hashes cannot use a fallback in production");
  }
  return DEV_PEPPER_FALLBACK;
}
