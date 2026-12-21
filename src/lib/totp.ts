import "server-only";
import { createHmac, randomBytes, timingSafeEqual, createHash } from "crypto";

/**
 * TOTP (RFC 6238) — time-based one-time passwords, self-contained.
 *
 * Implemented with Node's built-in crypto (HMAC-SHA1) so no new dependency
 * is added to the project. Compatible with Google Authenticator, Microsoft
 * Authenticator, Authy, 1Password, etc.
 *
 * Parameters follow the TOTP standard defaults that authenticator apps use:
 *   - HMAC-SHA1
 *   - 30-second step
 *   - 6 digits
 *   - Base32 (RFC 4648, no padding) secret
 *
 * Used by the optional admin 2FA feature:
 *   - setup:   generateSecret() → show otpauth URL / secret
 *   - enable:  verifyTotp(secret, code) → store + issue backup codes
 *   - login:   verifyTotpOrBackupCode(...)
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const CODE_DIGITS = 6;
const VERIFY_WINDOW = 1; // accept codes from ±1 step (clock drift tolerance)

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(s: string): Buffer {
  const clean = s.replace(/=+$/g, "").replace(/\s/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("invalid_base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Generate a new random TOTP secret (20 bytes = 160 bits, standard strength). */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** Compute the TOTP code for a given unix timestamp (ms). */
export function totpAt(secret: string, timeMs: number = Date.now()): string {
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 10 ** CODE_DIGITS).padStart(CODE_DIGITS, "0");
}

/** Constant-time string compare. */
function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Verify a TOTP code with ±1 step tolerance (handles clock drift).
 * Returns the matched step offset (0 = current) or null on failure.
 */
export function verifyTotp(secret: string, token: string): number | null {
  const clean = token.replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const now = Date.now();
  for (let drift = -VERIFY_WINDOW; drift <= VERIFY_WINDOW; drift++) {
    const candidate = totpAt(secret, now + drift * STEP_SECONDS * 1000);
    if (safeEqual(candidate, clean)) return drift;
  }
  return null;
}

/** otpauth:// URL for QR / manual entry in authenticator apps. */
export function otpauthUrl(secret: string, account: string, issuer = "WakeelyPro"): string {
  // Google's Key URI spec: label = issuer:account, each part percent-encoded,
  // the colon itself kept literal for maximum authenticator compatibility.
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(CODE_DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** SHA-256 hash (hex) used to store backup codes / TOTP tokens at rest. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token.trim().toUpperCase()).digest("hex");
}

/** Generate N one-time backup codes (e.g. "7F3K-9DQ2"). Returned plaintext ONCE. */
export function generateBackupCodes(n = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < n; i++) {
    const raw = base32Encode(randomBytes(5)).slice(0, 8); // 8 chars from 40 bits
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

/**
 * Verify a login code: tries the TOTP first, then unconsumed backup codes.
 * `backupHashes` is the stored JSON array of sha256 hashes; returns the
 * remaining hashes when a backup code was consumed (caller persists them).
 */
export function verifyTotpOrBackupCode(
  secret: string | null,
  token: string,
  backupHashes: string[] | null,
): { ok: boolean; usedBackupCode: boolean; remainingBackupHashes: string[] | null } {
  const clean = token.replace(/\s/g, "");
  if (secret) {
    const drift = verifyTotp(secret, clean);
    if (drift !== null) return { ok: true, usedBackupCode: false, remainingBackupHashes: backupHashes };
  }
  if (backupHashes && backupHashes.length) {
    const h = hashToken(clean);
    if (backupHashes.includes(h)) {
      return { ok: true, usedBackupCode: true, remainingBackupHashes: backupHashes.filter((x) => x !== h) };
    }
  }
  return { ok: false, usedBackupCode: false, remainingBackupHashes: backupHashes };
}
