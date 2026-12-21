import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Phase 15 — Feature flag + settings tests.
 *
 * Verifies that feature flags can be toggled and platform settings
 * can be read/written correctly.
 */

vi.mock("@/lib/db", () => {
  const flags: Record<string, any> = {
    ai_analysis: { id: "f1", key: "ai_analysis", label: "AI Analysis", enabled: true, enabledProd: null },
    maintenance_mode: { id: "f2", key: "maintenance_mode", label: "Maintenance Mode", enabled: false, enabledProd: null },
    appointments: { id: "f3", key: "appointments", label: "Appointments", enabled: true, enabledProd: true },
  };
  const settings: Record<string, any> = {
    consultation_price: { id: "s1", key: "consultation_price", value: "35", type: "number", label: "Consultation Price" },
    max_file_size_mb: { id: "s2", key: "max_file_size_mb", value: "4", type: "number", label: "Max File Size" },
  };
  return {
    prisma: {
      featureFlag: {
        findUnique: vi.fn(async ({ where }: any) => flags[where.key] ?? null),
        findMany: vi.fn(async () => Object.values(flags)),
        update: vi.fn(async ({ where, data }: any) => {
          flags[where.key] = { ...flags[where.key], ...data };
          return flags[where.key];
        }),
      },
      platformSetting: {
        findUnique: vi.fn(async ({ where }: any) => settings[where.key] ?? null),
        findMany: vi.fn(async () => Object.values(settings)),
        update: vi.fn(async ({ where, data }: any) => {
          settings[where.key] = { ...settings[where.key], ...data };
          return settings[where.key];
        }),
      },
    },
  };
});

import { prisma } from "@/lib/db";

describe("Phase 15 — Feature flags", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true for a missing flag (fail-open)", async () => {
    const { isFeatureEnabled } = await import("@/lib/admin/settings");
    const result = await isFeatureEnabled("nonexistent_flag");
    expect(result).toBe(true);
  });

  it("returns the enabled value for a flag in dev mode", async () => {
    const { isFeatureEnabled } = await import("@/lib/admin/settings");
    const result = await isFeatureEnabled("ai_analysis");
    expect(result).toBe(true);
  });

  it("returns false for maintenance_mode when disabled", async () => {
    const { isFeatureEnabled } = await import("@/lib/admin/settings");
    const result = await isFeatureEnabled("maintenance_mode");
    expect(result).toBe(false);
  });

  it("can toggle a flag via prisma update", async () => {
    await prisma.featureFlag.update({
      where: { key: "maintenance_mode" },
      data: { enabled: true },
    });
    const flag = await prisma.featureFlag.findUnique({ where: { key: "maintenance_mode" } });
    if (flag) expect(flag.enabled).toBe(true);
  });
});

describe("Phase 15 — Platform settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads a setting value as string", async () => {
    const { getPlatformSetting } = await import("@/lib/admin/settings");
    const val = await getPlatformSetting("consultation_price");
    expect(val).toBe("35");
  });

  it("reads a setting value as number", async () => {
    const { getPlatformSettingNumber } = await import("@/lib/admin/settings");
    const val = await getPlatformSettingNumber("consultation_price");
    expect(val).toBe(35);
  });

  it("returns null for a missing setting", async () => {
    const { getPlatformSetting } = await import("@/lib/admin/settings");
    const val = await getPlatformSetting("nonexistent_setting");
    expect(val).toBeNull();
  });

  it("returns null for a non-numeric setting when requesting number", async () => {
    // Override the mock to return a non-numeric value
    vi.mocked(prisma.platformSetting.findUnique).mockResolvedValueOnce({
      id: "s3", key: "bad", value: "not_a_number", type: "string", label: "Bad",
    } as any);
    const { getPlatformSettingNumber } = await import("@/lib/admin/settings");
    const val = await getPlatformSettingNumber("bad");
    expect(val).toBeNull();
  });
});
