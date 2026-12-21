import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { resolveSigningPepper } from "./guards";

/**
 * Signing-token primitives.
 *
 * Each signer gets a 256-bit random token; ONLY its peppered SHA-256 hash
 * is stored (LegalAgreementSigner.tokenHash). The plain token exists solely
 * in the emailed link (/sign/<token>). Verification is constant-time.
 * Tokens expire, and resend/revoke rotates or nulls the hash so old links
 * die immediately.
 */

function pepper(): string {
  // Same env secret the OTP store uses to pepper codes (JWT_SECRET).
  // Production refuses to run without a real secret (fails closed).
  return resolveSigningPepper(process.env);
}

export function generateSigningToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString("base64url");
  return { raw, hash: hashSigningToken(raw) };
}

export function hashSigningToken(raw: string): string {
  return createHash("sha256").update(`${raw}:${pepper()}`).digest("hex");
}

export function verifySigningToken(raw: string, storedHash: string | null): boolean {
  if (!raw || !storedHash) return false;
  const candidate = hashSigningToken(raw);
  if (candidate.length !== storedHash.length) return false;
  try {
    return timingSafeEqual(Buffer.from(candidate, "utf-8"), Buffer.from(storedHash, "utf-8"));
  } catch {
    return false;
  }
}

/** Purpose-bound OTP key for "prove you control this email before signing". */
export function signingOtpPurposeKey(signerId: string): string {
  return `agreement-sign:${signerId}`;
}

/** Default signing-link lifetime (days). Env-overridable per dispatch. */
export function defaultExpiryDays(): number {
  const n = parseInt(process.env.CONTRACT_DEFAULT_EXPIRY_DAYS ?? "14", 10);
  return Number.isFinite(n) && n > 0 && n <= 90 ? n : 14;
}
