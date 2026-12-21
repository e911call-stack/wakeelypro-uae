import "server-only";
import { prisma } from "@/lib/db";

/**
 * Phase 13 — Feature flags + platform settings.
 *
 * Both tables are read on EVERY request (via middleware or via individual
 * route checks), so we cache them in-process for the lifetime of the
 * serverless function invocation. Vercel serverless functions are
 * request-scoped (each invocation = fresh process), so the cache is
 * naturally invalidated between requests. Within a single request that
 * reads multiple flags (e.g. the middleware checking maintenance_mode +
 * registrations), this saves N-1 DB queries.
 *
 * The cache is invalidated by invalidateSettingsCache() — call this
 * after mutating any flag/setting via the admin API.
 */

interface FlagCache {
  flags: Map<string, { enabled: boolean; enabledProd: boolean | null; errorMessageAr: string | null; errorMessageEn: string | null }>;
  settings: Map<string, string>;
  loadedAt: number;
}

const _cache: FlagCache = {
  flags: new Map(),
  settings: new Map(),
  loadedAt: 0,
};

const CACHE_TTL_MS = 30_000; // 30s — safety net so a long-lived process doesn't serve stale flags forever

async function loadCache(): Promise<FlagCache> {
  if (_cache.loadedAt && Date.now() - _cache.loadedAt < CACHE_TTL_MS) {
    return _cache;
  }
  const [flags, settings] = await Promise.all([
    prisma.featureFlag.findMany(),
    prisma.platformSetting.findMany(),
  ]);
  _cache.flags.clear();
  for (const f of flags) {
    _cache.flags.set(f.key, {
      enabled: f.enabled,
      enabledProd: f.enabledProd,
      errorMessageAr: f.errorMessageAr,
      errorMessageEn: f.errorMessageEn,
    });
  }
  _cache.settings.clear();
  for (const s of settings) {
    _cache.settings.set(s.key, s.value);
  }
  _cache.loadedAt = Date.now();
  return _cache;
}

/**
 * Invalidate the in-process cache. Call after mutating any flag/setting.
 * Without this, the same serverless invocation would keep serving the old
 * value. (The 30s TTL is a safety net, not the primary invalidation path.)
 */
export function invalidateSettingsCache(): void {
  _cache.loadedAt = 0;
  _cache.flags.clear();
  _cache.settings.clear();
}

// ─── Feature Flags ──────────────────────────────────────────────────────

export async function getFeatureFlags() {
  // Always bypass cache for the admin UI — admins need to see the live DB state.
  return await prisma.featureFlag.findMany({
    orderBy: { key: "asc" },
  });
}

export async function getFeatureFlag(key: string) {
  return await prisma.featureFlag.findUnique({ where: { key } });
}

/**
 * Check if a feature flag is enabled. Uses the production-specific
 * override (enabledProd) when in production, falls back to the default
 * (enabled) otherwise.
 *
 * If the flag doesn't exist, returns true (fail-open — missing flags
 * don't block the app).
 *
 * Uses the in-process cache so multiple checks in the same request
 * cost 0 DB queries after the first.
 */
export async function isFeatureEnabled(key: string): Promise<boolean> {
  const cache = await loadCache();
  const flag = cache.flags.get(key);
  if (!flag) return true; // fail-open

  if (process.env.NODE_ENV === "production" && flag.enabledProd !== null) {
    return flag.enabledProd;
  }
  return flag.enabled;
}

/**
 * Get the maintenance message (Arabic + English) if maintenance_mode is on.
 * Returns null if maintenance mode is off.
 *
 * Used by the middleware to show a localized maintenance page.
 */
export async function getMaintenanceMessage(): Promise<{ ar: string; en: string } | null> {
  const cache = await loadCache();
  const flag = cache.flags.get("maintenance_mode");
  if (!flag) return null;

  const enabled = process.env.NODE_ENV === "production" && flag.enabledProd !== null
    ? flag.enabledProd
    : flag.enabled;
  if (!enabled) return null;

  return {
    ar: flag.errorMessageAr || "الموقع قيد الصيانة حالياً. سنعود قريباً.",
    en: flag.errorMessageEn || "The site is under maintenance. We'll be back shortly.",
  };
}

// ─── Platform Settings ──────────────────────────────────────────────────

export async function getPlatformSettings() {
  // Bypass cache for admin UI.
  return await prisma.platformSetting.findMany({
    orderBy: { key: "asc" },
  });
}

export async function getPlatformSetting(key: string): Promise<string | null> {
  const cache = await loadCache();
  return cache.settings.get(key) ?? null;
}

export async function getPlatformSettingNumber(key: string): Promise<number | null> {
  const raw = await getPlatformSetting(key);
  if (raw === null) return null;
  const n = parseFloat(raw);
  return isNaN(n) ? null : n;
}
