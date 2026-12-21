import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * F9 — AES-256-GCM encryption at rest for TOTP secrets.
 *
 * Threat: a database read exposure (dump, log, backup leak) previously yielded
 * every admin's second factor in usable form (the TOTP seed is THE shared
 * secret of the authenticator app). Encrypting at rest means the attacker
 * also needs TWO_FACTOR_ENCRYPTION_KEY (env var, NOT in the DB) to use it.
 *
 * Storage format: `v1.<iv_b64url>.<tag_b64url>.<ct_b64url>`
 *  - Random 12-byte IV per encryption (GCM requirement).
 *  - 16-byte auth tag → any DB tampering breaks decryption (fail closed).
 *  - Legacy values (raw base32 plaintext from before this deploy) are still
 *    verifiable via decryptTotpSecret's passthrough branch so existing 2FA
 *    admins are not locked out; the login path lazily re-encrypts them.
 *
 * Key management: TWO_FACTOR_ENCRYPTION_KEY is 32 random bytes, base64.
 *  - Production without a valid key → FAILS CLOSED (throws). 2FA setup/login
 *    will not silently fall back to plaintext.
 *  - Dev without a key → deterministic insecure dev key + loud warning, so
 *    local development keeps working.
 */

const DEV_KEY_SEED = "wakeelypro-dev-only-2fa-key-do-not-ship-32b";

let cachedKey: Buffer | null | undefined;

/** Resolved key, or null when unavailable (caller must fail closed). */
function getKey(): Buffer | null {
  if (cachedKey !== undefined) return cachedKey;
  const raw = process.env.TWO_FACTOR_ENCRYPTION_KEY;
  if (raw) {
    const buf = Buffer.from(raw, "base64");
    if (buf.length === 32) {
      cachedKey = buf;
      return cachedKey;
    }
    // Wrong length is a misconfiguration — same fail-closed treatment.
    console.error("[crypto-2fa] TWO_FACTOR_ENCRYPTION_KEY is set but is not 32 base64-decoded bytes.");
  } else if (process.env.NODE_ENV !== "production") {
    cachedKey = Buffer.from(DEV_KEY_SEED, "utf-8").subarray(0, 32);
    console.warn("[crypto-2fa] TWO_FACTOR_ENCRYPTION_KEY not set — using INSECURE dev key. Set it before production.");
    return cachedKey;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[crypto-2fa] TWO_FACTOR_ENCRYPTION_KEY is missing or invalid in production. " +
      "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"",
    );
  }
  cachedKey = null;
  return cachedKey;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

export function isEncryptedSecret(stored: string): boolean {
  return stored.startsWith("v1.");
}

/** Encrypt a TOTP secret for storage. Throws in production without a key. */
export function encryptTotpSecret(plaintextSecret: string): string {
  const key = getKey();
  if (!key) throw new Error("[crypto-2fa] encryption unavailable — key missing");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plaintextSecret, "utf-8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${b64url(iv)}.${b64url(tag)}.${b64url(ct)}`;
}

/**
 * Decrypt a stored TOTP secret.
 *  - `v1.` values are AES-GCM decrypted (tamper → throws → caller fails closed).
 *  - Legacy plaintext values pass through unchanged so pre-deploy 2FA admins
 *    can still log in (lazy migration re-encrypts on next login).
 */
export function decryptTotpSecret(stored: string): string {
  if (!isEncryptedSecret(stored)) return stored; // legacy base32 plaintext
  const key = getKey();
  if (!key) throw new Error("[crypto-2fa] decryption unavailable — key missing");
  const parts = stored.split(".");
  if (parts.length !== 4) throw new Error("[crypto-2fa] malformed ciphertext envelope");
  const iv = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const ct = Buffer.from(parts[3], "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf-8");
}

/** True when the stored value is still legacy plaintext and needs upgrading. */
export function needsLazyUpgrade(stored: string): boolean {
  return !isEncryptedSecret(stored);
}
