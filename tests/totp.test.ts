import { describe, it, expect } from "vitest";

/**
 * TOTP module tests.
 *
 * The main vector is the RFC 6238 reference test (SHA-1, 8 digits → truncated
 * here to our 6-digit configuration) with the standard secret
 * "12345678901234567890" (ASCII), Base32-encoded as
 * GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ.
 */
import {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  verifyTotp,
  totpAt,
  otpauthUrl,
  generateBackupCodes,
  hashToken,
  verifyTotpOrBackupCode,
} from "../src/lib/totp";

// RFC 6238 Appendix B reference times (unix seconds).
const RFC_VECTORS: Array<[number, string]> = [
  [59, "287082"],
  [1111111109, "081804"],
  [1111111111, "050471"],
  [1234567890, "005924"],
  [2000000000, "279037"],
];

const RFC_SECRET_B32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // "12345678901234567890" ×2

describe("totp", () => {
  it("base32 round-trips", () => {
    const buf = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
  });

  it("matches RFC 6238 reference vectors", () => {
    for (const [unixSeconds, expected] of RFC_VECTORS) {
      expect(totpAt(RFC_SECRET_B32, unixSeconds * 1000)).toBe(expected);
    }
  });

  it("accepts the current code and ±1 step drift, rejects others", () => {
    const now = Date.now();
    const current = totpAt(RFC_SECRET_B32, now);
    const next = totpAt(RFC_SECRET_B32, now + 30_000);
    expect(verifyTotp(RFC_SECRET_B32, current)).not.toBeNull();
    expect(verifyTotp(RFC_SECRET_B32, next)).not.toBeNull(); // next step = drift 1
    expect(verifyTotp(RFC_SECRET_B32, "000000")).toBeNull();
    expect(verifyTotp(RFC_SECRET_B32, "abc")).toBeNull();
  });

  it("generates valid secrets and otpauth URLs", () => {
    const s = generateTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    const url = otpauthUrl(s, "admin@wakeelypro.ae");
    expect(url).toContain("otpauth://totp/WakeelyPro:admin%40wakeelypro.ae");
    expect(url).toContain(`secret=${s}`);
  });

  it("backup codes work once, then are consumed", () => {
    const codes = generateBackupCodes(4);
    expect(codes).toHaveLength(4);
    const hashes = codes.map((c) => hashToken(c));
    const first = codes[0];

    const ok = verifyTotpOrBackupCode(null, first.toLowerCase(), hashes);
    expect(ok.ok).toBe(true);
    expect(ok.usedBackupCode).toBe(true);
    expect(ok.remainingBackupHashes).toHaveLength(3);

    const replay = verifyTotpOrBackupCode(null, first, ok.remainingBackupHashes);
    expect(replay.ok).toBe(false);

    const miss = verifyTotpOrBackupCode(null, "AAAA-BBBB", hashes);
    expect(miss.ok).toBe(false);
  });
});
