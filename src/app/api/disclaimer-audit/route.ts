import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma as db } from '@/lib/db';
import { enforceRateLimit } from '@/lib/rate-limit';
import { verifySessionStrict } from "@/lib/session-server";
import { requirePermission } from '@/lib/session-server';
import { handleApiError } from '@/lib/api-error';

/**
 * Disclaimer acknowledgment audit trail.
 *
 * SECURITY FIX (audit C2): the previous version of this endpoint was
 * unauthenticated and accepted `userId` / `lawyerId` / `serviceId` /
 * `caseId` directly from the request body. Anyone could forge audit rows
 * attributed to arbitrary user IDs — destroying the legal non-repudiation
 * value of the audit trail. The GET endpoint likewise returned audit rows
 * for any `?userId=` parameter without authentication.
 *
 * Now: POST requires a valid session and uses `session.id` as `actorId`
 * (any body `userId` is ignored). GET requires `audit:read` permission
 * (admin-only by default). Both still respect the rate limit.
 */

const PostSchema = z.object({
  // Accepted for backward compat with the existing client payload, but
  // NEVER used as the actorId — actorId is always session.id.
  userId: z.string().max(64).optional(),
  lawyerId: z.string().max(64).optional(),
  serviceId: z.string().max(64).optional(),
  caseId: z.string().max(64).optional(),
  disclaimerVersion: z.string().min(1).max(64),
  language: z.enum(['en', 'ar']),
  pagePath: z.string().max(300).optional(),
});

const GetQuerySchema = z.object({
  userId: z.string().max(64).optional(),
  lawyerId: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export async function POST(request: NextRequest) {
  try {
    // ── Authentication: actor must be a logged-in user. ──
    // session.id is the canonical actorId — body.userId is ignored.
    const session = await verifySessionStrict();
    if (!session) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    const denied = await enforceRateLimit(request, {
      bucket: 'disclaimer-audit',
      identity: session.id,
      perMinute: 20,
      perHour: 100,
    });
    if (denied) return denied;

    let body: z.infer<typeof PostSchema>;
    try {
      const raw = await request.json();
      const parsed = PostSchema.safeParse(raw);
      if (!parsed.success) {
        return NextResponse.json(
          { error: 'invalid_request', details: parsed.error.flatten() },
          { status: 400 },
        );
      }
      body = parsed.data;
    } catch {
      return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    }

    const ipAddress =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'unknown';

    const userAgent = request.headers.get('user-agent') || undefined;

    // actorId is ALWAYS the authenticated session — never body.userId.
    // body.lawyerId / serviceId / caseId are stored as metadata ONLY when
    // the session's role makes them appropriate (e.g. a CITIZEN cannot
    // forge a row claiming to be on behalf of an arbitrary lawyer).
    // Prisma.InputJsonValue (not Record<string, unknown>): the auditLog.metadata
    // column is a Prisma JSON field and tsc rejects `unknown`/`undefined` values
    // in its input type. pagePath is optional in the schema, so add it conditionally.
    const metadata: Record<string, Prisma.InputJsonValue> = {
      disclaimerVersion: body.disclaimerVersion,
      language: body.language,
    };
    if (body.pagePath !== undefined) metadata.pagePath = body.pagePath;
    if (session.role === 'LAWYER' || session.role === 'ADMIN') {
      // Only lawyers/admins may attach lawyerId/serviceId/caseId context.
      if (body.lawyerId) metadata.lawyerId = body.lawyerId;
      if (body.serviceId) metadata.serviceId = body.serviceId;
      if (body.caseId) metadata.caseId = body.caseId;
    }

    const acknowledgment = await db.auditLog.create({
      data: {
        actorId: session.id,
        action: 'disclaimer.acknowledged',
        entity: 'DisclaimerAcknowledgment',
        entityId: `disclaimer-${Date.now()}`,
        // Prisma's Json column input needs InputJsonValue; the codebase
        // pattern (see src/lib/admin/payments.ts) casts the composed object.
        metadata: metadata as unknown as Prisma.InputJsonValue,
        ipAddress,
        userAgent,
        reasonCode: 'legal_compliance',
      },
    });

    return NextResponse.json({
      success: true,
      id: acknowledgment.id,
      timestamp: acknowledgment.createdAt,
    });
  } catch (error) {
    return handleApiError('disclaimer-audit:post', error);
  }
}

export async function GET(request: NextRequest) {
  try {
    // ── Authorization: only admins with audit:read may query. ──
    // This was previously unauthenticated, making it an enumeration oracle
    // for valid userIds. Now it requires an explicit permission.
    await requirePermission('audit:read');

    const { searchParams } = new URL(request.url);
    const parsed = GetQuerySchema.safeParse({
      userId: searchParams.get('userId') ?? undefined,
      lawyerId: searchParams.get('lawyerId') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      offset: searchParams.get('offset') ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'invalid_request', details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const { userId, lawyerId, limit, offset } = parsed.data;

    // Build where clause based on filters
    const where: Record<string, unknown> = { action: 'disclaimer.acknowledged' };
    if (userId) where.actorId = userId;
    if (lawyerId) where.metadata = { path: ['lawyerId'], equals: lawyerId };

    const [acknowledgments, total] = await Promise.all([
      db.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      db.auditLog.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: acknowledgments,
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + limit < total,
      },
    });
  } catch (error) {
    return handleApiError('disclaimer-audit:get', error);
  }
}
