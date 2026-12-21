import "server-only";

/**
 * Free-lookup allowance for anonymous visitors of the live voice call.
 *
 * A signed (HMAC) cookie counts law lookups. After FREE_LAW_LOOKUPS the
 * visitor must sign in. This is a product limit, not a security boundary:
 * clearing cookies resets it, which is why the route ALSO applies an IP-keyed
 * rate limit as the abuse backstop. A cookie that fails verification is
 * treated as exhausted (tampering never grants extra lookups).
 */

import { createHmac, timingSafeEqual } from "node:crypto";
import { resolveJwtSecret } from "@/lib/jwt-secret";
import { FREE_LAW_LOOKUPS } from "./law-tools";

export const FREE_COOKIE = "wk_law_free";
export const FREE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function sign(count: number): string | null {
  const r = resolveJwtSecret();
  if (!r.secret) return null; // production without a valid secret → no free tier
  return createHmac("sha256", r.secret).update(`law-free:${count}`).digest("base64url");
}

export function serializeFreeCount(count: number): string | null {
  const sig = sign(count);
  return sig ? `${count}.${sig}` : null;
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=") || null;
  }
  return null;
}

/** Lookups already used by this visitor (FREE_LAW_LOOKUPS when unusable). */
export function readFreeUsed(req: Request): number {
  const raw = readCookie(req.headers.get("cookie"), FREE_COOKIE);
  if (!raw) return 0; // first visit
  const dot = raw.indexOf(".");
  const n = Number(raw.slice(0, dot));
  const sig = raw.slice(dot + 1);
  if (dot < 1 || !Number.isInteger(n) || n < 0) return FREE_LAW_LOOKUPS;
  const expected = sign(n);
  if (!expected) return FREE_LAW_LOOKUPS;
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return FREE_LAW_LOOKUPS;
  return Math.min(n, FREE_LAW_LOOKUPS);
}
