// tests/crypto-2fa.test.ts
// F9 regression tests: TOTP secrets are stored AES-256-GCM encrypted at rest,
// tamper-detection fails closed, legacy plaintext seeds keep working (lazy
// migration), and production without TWO_FACTOR_ENCRYPTION_KEY refuses to
// operate instead of falling back to plaintext.
import { describe, it, expect, vi, afterEach } from "vitest";

const savedEnv = { ...process.env };

afterEach(() => {
  process.env = { ...savedEnv };
  vi.resetModules();
});

async function freshCrypto() {
  vi.resetModules();
  return import("@/lib/crypto-2fa");
}

function withEnv(env: Record<string, string | undefined>) {
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

const KEY = Buffer.alloc(32, 7).toString("base64"); // 32 bytes, test key
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"; // base32 sample

describe("encryptTotpSecret / decryptTotpSecret (F9)", () => {
  it("roundtrips and never stores the plaintext secret", async () => {
    withEnv({ NODE_ENV: "test", TWO_FACTOR_ENCRYPTION_KEY: KEY });
    const { encryptTotpSecret, decryptTotpSecret } = await freshCrypto();

    const stored = encryptTotpSecret(SECRET);
    // DB-dump safety: the ciphertext must not contain the raw base32 secret.
    expect(stored).not.toContain(SECRET);
    expect(stored.startsWith("v1.")).toBe(true);
    expect(decryptTotpSecret(stored)).toBe(SECRET);
  });

  it("produces a fresh IV per call (same secret → different ciphertexts)", async () => {
    withEnv({ NODE_ENV: "test", TWO_FACTOR_ENCRYPTION_KEY: KEY });
    const { encryptTotpSecret } = await freshCrypto();
    expect(encryptTotpSecret(SECRET)).not.toBe(encryptTotpSecret(SECRET));
  });

  it("fails closed on ciphertext tampering (GCM auth tag)", async () => {
    withEnv({ NODE_ENV: "test", TWO_FACTOR_ENCRYPTION_KEY: KEY });
    const { encryptTotpSecret, decryptTotpSecret } = await freshCrypto();

    const stored = encryptTotpSecret(SECRET);
    const parts = stored.split(".");
    const ct = Buffer.from(parts[3], "base64url");
    ct[0] = ct[0] ^ 0xff; // flip a byte
    const tampered = [parts[0], parts[1], parts[2], ct.toString("base64url")].join(".");
    expect(() => decryptTotpSecret(tampered)).toThrow();
  });

  it("legacy plaintext seeds pass through (existing 2FA admins keep working)", async () => {
    withEnv({ NODE_ENV: "test", TWO_FACTOR_ENCRYPTION_KEY: KEY });
    const { decryptTotpSecret, needsLazyUpgrade } = await freshCrypto();
    expect(decryptTotpSecret(SECRET)).toBe(SECRET);
    expect(needsLazyUpgrade(SECRET)).toBe(true);
    expect(needsLazyUpgrade("v1.a.b.c")).toBe(false);
  });
});

describe("key handling (F9 fail-closed)", () => {
  it("production without a key → encrypt and decrypt throw (no plaintext fallback)", async () => {
    withEnv({ NODE_ENV: "production", TWO_FACTOR_ENCRYPTION_KEY: undefined });
    const { encryptTotpSecret, decryptTotpSecret } = await freshCrypto();
    expect(() => encryptTotpSecret(SECRET)).toThrow(/TWO_FACTOR_ENCRYPTION_KEY/);
    expect(() => decryptTotpSecret("v1.a.b.c")).toThrow(/TWO_FACTOR_ENCRYPTION_KEY/);
    // Legacy passthrough still works (read-only compat, no key needed).
    expect(decryptTotpSecret(SECRET)).toBe(SECRET);
  });

  it("production with a wrong-length key → throws", async () => {
    withEnv({ NODE_ENV: "production", TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(16, 1).toString("base64") });
    const { encryptTotpSecret } = await freshCrypto();
    expect(() => encryptTotpSecret(SECRET)).toThrow();
  });

  it("dev without a key works (insecure dev key, loudly warned)", async () => {
    withEnv({ NODE_ENV: "development", TWO_FACTOR_ENCRYPTION_KEY: undefined });
    const { encryptTotpSecret, decryptTotpSecret } = await freshCrypto();
    const stored = encryptTotpSecret(SECRET);
    expect(decryptTotpSecret(stored)).toBe(SECRET);
  });
});

describe("integration with TOTP verification (F9)", () => {
  it("a legacy-encrypted-then-migrated secret still verifies the same code", async () => {
    withEnv({ NODE_ENV: "test", TWO_FACTOR_ENCRYPTION_KEY: KEY });
    const { encryptTotpSecret, decryptTotpSecret } = await freshCrypto();
    const { generateTotpSecret, verifyTotp, totpAt } = await import("@/lib/totp");

    const seed = generateTotpSecret();
    const code = totpAt(seed); // valid right now

    // Path 1: legacy plaintext stored → decrypt passthrough → verify OK.
    expect(verifyTotp(decryptTotpSecret(seed), code)).not.toBeNull();

    // Path 2: after lazy migration (encrypted) → decrypt → same code verifies.
    const stored = encryptTotpSecret(seed);
    expect(verifyTotp(decryptTotpSecret(stored), code)).not.toBeNull();
  });
});
