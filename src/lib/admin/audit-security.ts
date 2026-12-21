import "server-only";
import { prisma } from "@/lib/db";

// ─── Audit Log ──────────────────────────────────────────────────────────

export interface AuditLogFilters {
  search?: string;
  action?: string | "ALL";
  entity?: string | "ALL";
  actorId?: string;
  /** ISO date string — filter logs created at or after this date. */
  startDate?: string;
  /** ISO date string — filter logs created at or before this date. */
  endDate?: string;
  page: number;
  pageSize: number;
}

export async function getAdminAuditLogs(filters: AuditLogFilters) {
  const { search, action, entity, actorId, startDate, endDate, page, pageSize } = filters;
  const skip = (page - 1) * pageSize;
  const where: Record<string, unknown> = {};
  if (search) {
    where.OR = [
      { action: { contains: search, mode: "insensitive" } },
      { entityId: { contains: search, mode: "insensitive" } },
      { reasonCode: { contains: search, mode: "insensitive" } },
    ];
  }
  if (action && action !== "ALL") where.action = { contains: action, mode: "insensitive" };
  if (entity && entity !== "ALL") where.entity = entity;
  if (actorId) where.actorId = actorId;

  // Date range filter — both bounds are inclusive.
  if (startDate || endDate) {
    const createdAtFilter: Record<string, Date> = {};
    if (startDate) createdAtFilter.gte = new Date(startDate);
    if (endDate) createdAtFilter.lte = new Date(endDate);
    where.createdAt = createdAtFilter;
  }

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where, skip, take: pageSize,
      orderBy: { createdAt: "desc" },
    }),
    prisma.auditLog.count({ where }),
  ]);

  // Fetch actor names separately (actorId is a plain string, not a relation)
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean))] as string[];
  let actorNames: Record<string, string> = {};
  if (actorIds.length > 0) {
    const actors = await prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    actorNames = Object.fromEntries(actors.map((a) => [a.id, a.name]));
  }

  return {
    logs: rows.map((r) => ({
      ...r,
      actorName: r.actorId ? (actorNames[r.actorId] ?? "—") : "system",
    })),
    total, page, pageSize, totalPages: Math.ceil(total / pageSize),
  };
}

/**
 * Get all distinct action types from the audit log, for populating the
 * action filter dropdown. Returns them sorted alphabetically with counts.
 */
export async function getAuditActionTypes(): Promise<Array<{ action: string; count: number }>> {
  const grouped = await prisma.auditLog.groupBy({
    by: ["action"],
    _count: { action: true },
    orderBy: { action: "asc" },
  });
  return grouped.map((g) => ({ action: g.action, count: g._count.action }));
}

/**
 * Get all distinct entity types from the audit log, for populating the
 * entity filter dropdown.
 */
export async function getAuditEntityTypes(): Promise<Array<{ entity: string; count: number }>> {
  const grouped = await prisma.auditLog.groupBy({
    by: ["entity"],
    _count: { entity: true },
    orderBy: { entity: "asc" },
  });
  return grouped.map((g) => ({ entity: g.entity, count: g._count.entity }));
}

export async function getAdminAuditLogById(id: string) {
  const log = await prisma.auditLog.findUnique({ where: { id } });
  if (!log) return null;
  let actorName: string | null = null;
  if (log.actorId) {
    const actor = await prisma.user.findUnique({ where: { id: log.actorId }, select: { name: true } });
    actorName = actor?.name ?? null;
  }
  return { ...log, actorName };
}

/**
 * Export audit logs as CSV. Used by the /admin/audit/export endpoint.
 * Returns the CSV as a string — the route handler sets the Content-Type
 * + Content-Disposition headers.
 *
 * Columns: id, createdAt, action, entity, entityId, actorId, actorName,
 * reasonCode, ipAddress, userAgent, before, after, metadata
 *
 * The JSON columns (before, after, metadata) are JSON-encoded so they
 * can be parsed back if needed. All values are double-quoted and any
 * embedded double-quotes are escaped per RFC 4180.
 */
export async function exportAuditLogsCsv(filters: Omit<AuditLogFilters, "page" | "pageSize">): Promise<string> {
  const result = await getAdminAuditLogs({ ...filters, page: 1, pageSize: 10000 });
  const headers = [
    "id", "createdAt", "action", "entity", "entityId",
    "actorId", "actorName", "reasonCode", "ipAddress", "userAgent",
    "before", "after", "metadata",
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    // Escape embedded double-quotes by doubling them per RFC 4180.
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = result.logs.map((log) =>
    [
      log.id,
      log.createdAt.toISOString(),
      log.action,
      log.entity,
      log.entityId,
      log.actorId ?? "",
      log.actorName ?? "",
      log.reasonCode ?? "",
      log.ipAddress ?? "",
      log.userAgent ?? "",
      log.before,
      log.after,
      log.metadata,
    ].map(escapeCsv).join(","),
  );

  return [headers.map(escapeCsv).join(","), ...rows].join("\n");
}

// ─── Security Events ───────────────────────────────────────────────────

export async function getSecurityEvents() {
  // Security-relevant audit log entries
  const securityActions = [
    "user.suspended", "user.reactivated", "user.sessions_revoked",
    "staff.role_changed", "staff.permission_changed", "staff.promoted",
    "lawyer.verified", "lawyer.rejected",
    "document.quarantined",
    "flag.changed",
  ];
  const [events, failedLogins] = await Promise.all([
    prisma.auditLog.findMany({
      where: { action: { in: securityActions } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.auditLog.findMany({
      where: { action: { contains: "failed", mode: "insensitive" } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  // Fetch actor names
  const actorIds = [...new Set([...events, ...failedLogins].map((r) => r.actorId).filter(Boolean))] as string[];
  let actorNames: Record<string, string> = {};
  if (actorIds.length > 0) {
    const actors = await prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, name: true },
    });
    actorNames = Object.fromEntries(actors.map((a) => [a.id, a.name]));
  }

  return {
    securityActions: events.map((e) => ({
      ...e,
      actorName: e.actorId ? (actorNames[e.actorId] ?? "—") : "system",
    })),
    failedLogins: failedLogins.map((e) => ({
      ...e,
      actorName: e.actorId ? (actorNames[e.actorId] ?? "—") : "system",
    })),
  };
}

/**
 * Security stats for the security page header.
 * Returns counts of security-relevant events in the last 24h + 7d.
 */
export async function getSecurityStats(): Promise<{
  securityEvents24h: number;
  securityEvents7d: number;
  failedLogins24h: number;
  failedLogins7d: number;
  suspendedUsers: number;
  roleChanges7d: number;
}> {
  const now = Date.now();
  const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

  const securityActions = [
    "user.suspended", "user.reactivated", "user.sessions_revoked",
    "staff.role_changed", "staff.permission_changed", "staff.promoted",
    "lawyer.verified", "lawyer.rejected",
    "document.quarantined", "flag.changed",
  ];

  const [
    securityEvents24h,
    securityEvents7d,
    failedLogins24h,
    failedLogins7d,
    roleChanges7d,
  ] = await Promise.all([
    prisma.auditLog.count({
      where: { action: { in: securityActions }, createdAt: { gte: dayAgo } },
    }),
    prisma.auditLog.count({
      where: { action: { in: securityActions }, createdAt: { gte: weekAgo } },
    }),
    prisma.auditLog.count({
      where: { action: { contains: "failed", mode: "insensitive" }, createdAt: { gte: dayAgo } },
    }),
    prisma.auditLog.count({
      where: { action: { contains: "failed", mode: "insensitive" }, createdAt: { gte: weekAgo } },
    }),
    prisma.auditLog.count({
      where: {
        action: { in: ["staff.role_changed", "staff.permission_changed", "staff.promoted"] },
        createdAt: { gte: weekAgo },
      },
    }),
  ]);

  // Count currently-suspended users (revokedAt is set).
  const suspendedUsers = await prisma.user.count({
    where: { revokedAt: { not: null } },
  });

  return {
    securityEvents24h,
    securityEvents7d,
    failedLogins24h,
    failedLogins7d,
    suspendedUsers,
    roleChanges7d,
  };
}

// ─── Stats ──────────────────────────────────────────────────────────────

export async function getAuditStats() {
  const [total, today, weekAgo, adminActions, userActions] = await Promise.all([
    prisma.auditLog.count(),
    prisma.auditLog.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    prisma.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } } }),
    prisma.auditLog.count({ where: { actorId: { not: null } } }),
    prisma.auditLog.groupBy({
      by: ["action"],
      _count: true,
      orderBy: { _count: { action: "desc" } },
      take: 10,
    }),
  ]);

  return { total, today, weekAgo, adminActions, topActions: userActions };
}
