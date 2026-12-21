/**
 * Shared helpers for Valet API routes.
 *
 * `ensureWorkspace` resolves (or creates) the workspace for the supplied
 * user. It is safe under concurrent first-login scenarios because it
 * first reads any existing membership, then writes only if missing.
 *
 * `requireValetAccess` is the single entry point every `/api/valet/*` route
 * should call first. It:
 *   1. Authenticates the session (401 if missing).
 *   2. Ensures a workspace exists for the user.
 *   3. Ensures a WorkspaceMember row links the user to that workspace.
 *   4. Returns `{ user, workspaceId, lawyerName }` for downstream use.
 *
 * NOTE: the previous implementation cached `_workspaceId` in a module-level
 * variable. That was fundamentally unsafe in a serverless / multi-tenant
 * runtime — it survived across requests served by the same warm Lambda,
 * so user A's workspace id would be returned to user B. The cache has
 * been removed; ensureWorkspace() now does a single indexed lookup per call.
 */
import 'server-only'

import { db } from '@/lib/db'
import { getServerSession, requireFreshRole, type SessionPayload } from '@/lib/session-server'
import { NextResponse } from 'next/server'

// ---------------------------------------------------------------------------
// Workspace resolution
// ---------------------------------------------------------------------------

/**
 * Find (or create) the workspace for the supplied user.
 *
 * Strategy: a user is linked to a workspace via `WorkspaceMember`. If they
 * already have a membership, reuse that workspace. Otherwise, create a
 * personal workspace named after the user and add them as a LAWYER member.
 *
 * F8/F21: creation runs inside a transaction and relies on the DB-level
 * `WorkspaceMember.userId @unique` index (migration
 * 20261019000000_workspace_member_unique_user). Under a true race (two
 * concurrent first-logins for the same brand-new user), the loser hits the
 * unique violation (P2002) and re-reads the winner's workspace — duplicate
 * workspaces are now IMPOSSIBLE, not just unlikely.
 *
 * If no `userId` is supplied (e.g. from the seed script), falls back to the
 * shared default workspace.
 */
export async function ensureWorkspace(userId?: string): Promise<string> {
  if (!userId) {
    // No user supplied — fall back to the single shared workspace.
    // Only useful for the seed script / dev tooling.
    return ensureSharedWorkspace()
  }

  // 1. Does the user already have a workspace membership?
  const membership = await db.workspaceMember.findFirst({
    where: { userId },
    select: { workspaceId: true },
  })
  if (membership) return membership.workspaceId

  // 2. Otherwise, create a personal workspace for them.
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { name: true },
  })
  const workspaceName = user?.name || 'مساحة العمل الخاصة'

  try {
    const created = await db.$transaction(async (tx) => {
      return tx.workspace.create({
        data: {
          name: workspaceName,
          nameEn: workspaceName,
          members: {
            create: {
              userId,
              role: 'LAWYER',
            },
          },
        },
      })
    })
    return created.id
  } catch (e: unknown) {
    // Concurrent first-login: the other request won the unique index.
    // Re-read and reuse the winner's workspace.
    if (
      typeof e === 'object' && e !== null &&
      'code' in e && (e as { code?: string }).code === 'P2002'
    ) {
      const winner = await db.workspaceMember.findFirst({
        where: { userId },
        select: { workspaceId: true },
      })
      if (winner) return winner.workspaceId
    }
    throw e
  }
}

/**
 * Legacy fallback: a single shared workspace. Used only by the seed script
 * and during dev. Production traffic must always go through `requireValetAccess`
 * which attaches a real user.
 */
async function ensureSharedWorkspace(): Promise<string> {
  const existing = await db.workspace.findFirst({ select: { id: true } })
  if (existing) return existing.id
  const created = await db.workspace.create({
    data: {
      name: 'مساحة العمل الافتراضية',
      nameEn: 'Default Workspace',
    },
  })
  return created.id
}

/**
 * Resolve a lawyer display name from a session, gracefully falling back
 * to a generic label so the UI never shows raw `undefined`.
 */
function resolveLawyerName(session: SessionPayload): string {
  return session.name || 'محامي'
}

// ---------------------------------------------------------------------------
// Auth entry point
// ---------------------------------------------------------------------------

export interface ValetAccess {
  user: SessionPayload
  workspaceId: string
  lawyerName: string
}

/**
 * Authenticate the request, verify the role FRESH from the DB, and resolve
 * the caller's workspace.
 *
 * F8 (product decision): Valet is a LAWYER workspace. CITIZEN accounts are
 * refused with 403 on every /api/valet/* route; ADMIN passes (platform
 * admins may inspect workspaces). The role is re-read from the DB via
 * `requireFreshRole` — a stale/escalated JWT claim alone is not enough.
 *
 * Returns `{ user, workspaceId, lawyerName }` on success. On failure,
 * returns a `NextResponse` (401 unauthenticated / 403 role denied) — callers
 * should propagate it directly:
 *
 *   const access = await requireValetAccess()
 *   if (access instanceof NextResponse) return access
 */
export async function requireValetAccess(): Promise<ValetAccess | NextResponse> {
  let user: SessionPayload
  try {
    const { session } = await requireFreshRole('LAWYER', 'ADMIN')
    user = {
      id: session.id,
      name: session.name,
      role: session.role,
      phone: session.phone,
      email: session.email,
      lawyerId: session.lawyerId,
    }
  } catch {
    // requireFreshRole redirects (throws) on auth/role failure. Distinguish
    // 401 (not signed in) from 403 (signed in but CITIZEN).
    const maybe = await getServerSession()
    if (!maybe?.id) {
      return NextResponse.json({ error: 'غير مصرح' }, { status: 401 })
    }
    return NextResponse.json(
      { error: 'هذه المساحة متاحة للمحامين فقط' },
      { status: 403 },
    )
  }

  const workspaceId = await ensureWorkspace(user.id)

  // Best-effort: make sure the WorkspaceMember row exists. upsert is safe
  // under concurrent first-login scenarios because of the
  // `@@unique([workspaceId, userId])` constraint on WorkspaceMember.
  await db.workspaceMember
    .upsert({
      where: {
        workspaceId_userId: { workspaceId, userId: user.id },
      },
      create: { workspaceId, userId: user.id, role: 'LAWYER' },
      update: {},
    })
    .catch(() => {
      // Non-fatal — the row may already exist from `ensureWorkspace` above.
    })

  return { user, workspaceId, lawyerName: resolveLawyerName(user) }
}

