import "server-only";
import { prisma } from "./db";

/**
 * Audit-log writer. Best-effort: if the DB is unreachable or the AuditLog
 * table does not exist, the call site keeps working and we just log to console.
 *
 * Decision §10.2 — extended to write to dedicated columns (before/after/
 * ipAddress/userAgent/reasonCode) in addition to the existing metadata JSON.
 *
 * Usage:
 *   await audit("tool.search_uae_legislation", "LegalCorpus", "", {
 *     actorId: session.id,
 *     ip: clientIp,
 *     userAgent: req.headers.get("user-agent"),
 *     ok: true, query, resultCount: r.length,
 *   });
 *
 *   await audit("matter.lawyer_assigned", "LegalMatter", matter.id, {
 *     actorId: session.id,
 *     reasonCode: "client_self_assign",
 *     before: { lawyerId: null },
 *     after: { lawyerId: "lawyer_xxx" },
 *   });
 */

export interface AuditContext {
  /** actorId may be null for unauthenticated events (e.g. OTP request, MCP public calls). */
  actorId?: string | null;
  ip?: string;
  userAgent?: string;
  /** Structured reason code (Decision §10.2). e.g. "policy_violation", "client_self_assign". */
  reasonCode?: string;
  /** Entity state before the action (for diff). Decision §10.2. */
  before?: object;
  /** Entity state after the action (for diff). Decision §10.2. */
  after?: object;
  [key: string]: unknown;
}

export async function audit(
  action: string,
  entity: string,
  entityId: string,
  metadata?: AuditContext,
  ok = true,
): Promise<void> {
  // The metadata JSON column still holds everything (including ok/ip/userAgent
  // for backwards compat with existing readers), but the dedicated columns
  // are now also populated for indexing + structured queries.
  const payload = {
    ok,
    ip: metadata?.ip,
    userAgent: metadata?.userAgent,
    reasonCode: metadata?.reasonCode,
    ...metadata,
  };
  try {
    // Prisma requires DbNull for nullable JSON columns. Importing the runtime
    // avoids the verbose `Prisma.JsonNull` enum import in this module.
    const { Prisma } = await import("@prisma/client");
    await prisma.auditLog.create({
      data: {
        actorId: metadata?.actorId ?? null,
        action,
        entity,
        entityId: entityId || "n/a",
        metadata: payload as object,
        before: metadata?.before ? (metadata.before as object) : Prisma.JsonNull,
        after: metadata?.after ? (metadata.after as object) : Prisma.JsonNull,
        ipAddress: metadata?.ip ?? null,
        userAgent: metadata?.userAgent ?? null,
        reasonCode: metadata?.reasonCode ?? null,
      },
    });
  } catch (e) {
    // Never let an audit-log failure break the request.
    console.warn(
      `[audit] failed to persist ${action}:`,
      e instanceof Error ? e.message : String(e),
    );
  }
}
