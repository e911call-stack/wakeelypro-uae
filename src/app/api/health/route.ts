import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isStorageConfigured } from "@/lib/storage";
import { isGeminiConfigured } from "@/lib/ai-gemini";
import { getRateLimiterBackend } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CheckStatus = "ok" | "degraded" | "down";

interface HealthCheck {
  name: string;
  status: CheckStatus;
  latencyMs?: number;
  detail?: string;
}

async function checkDb(): Promise<HealthCheck> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { name: "database", status: "ok", latencyMs: Date.now() - start };
  } catch {
    // Audit fix (§5.11): this endpoint is unauthenticated — never echo raw
    // Prisma/connection error text (host, region, DSN fragments) to
    // anonymous callers. The full error still goes to server logs.
    return {
      name: "database",
      status: "down",
      latencyMs: Date.now() - start,
      detail: process.env.NODE_ENV === "production" ? "database_unavailable" : undefined,
    };
  }
}

function checkStorage(): HealthCheck {
  if (!isStorageConfigured()) {
    return { name: "blob_storage", status: "degraded", detail: "BLOB_READ_WRITE_TOKEN not set" };
  }
  return { name: "blob_storage", status: "ok" };
}

function checkGemini(): HealthCheck {
  if (!isGeminiConfigured()) {
    return { name: "gemini", status: "degraded", detail: "api_key_missing" };
  }
  return { name: "gemini", status: "ok" };
}

function checkJwtSecret(): HealthCheck {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      return { name: "jwt_secret", status: "down", detail: "missing_or_too_short_in_production" };
    }
    return { name: "jwt_secret", status: "degraded", detail: "dev_fallback_in_use" };
  }
  return { name: "jwt_secret", status: "ok" };
}

function checkRateLimiter(): HealthCheck {
  // F2: report through the single source of truth in rate-limit.ts.
  const backend = getRateLimiterBackend();
  if (backend === "upstash") return { name: "rate_limiter", status: "ok" };
  if (backend === "MISSING") {
    return {
      name: "rate_limiter",
      status: "down",
      detail: "UPSTASH_REDIS_REST_URL/TOKEN missing in production — rate-limit will refuse requests",
    };
  }
  return { name: "rate_limiter", status: "degraded", detail: "in_memory_only_dev" };
}

export async function GET() {
  const checks: HealthCheck[] = [];
  checks.push(await checkDb());
  checks.push(checkStorage());
  checks.push(checkGemini());
  checks.push(checkJwtSecret());
  checks.push(checkRateLimiter());

  const hasDown = checks.some((c) => c.status === "down");
  const hasDegraded = checks.some((c) => c.status === "degraded");
  const overall = hasDown ? "down" : hasDegraded ? "degraded" : "ok";
  const httpStatus = hasDown ? 503 : 200;

  return NextResponse.json(
    {
      status: overall,
      timestamp: new Date().toISOString(),
      // F2: explicit machine-readable limiter backend — "upstash" | "MISSING".
      // MISSING in production means every rate-limited endpoint returns 429.
      rateLimiterBackend: getRateLimiterBackend(),
      checks: checks.reduce(
        (acc, c) => {
          acc[c.name] = {
            status: c.status,
            ...(c.latencyMs !== undefined ? { latencyMs: c.latencyMs } : {}),
            ...(c.detail ? { detail: c.detail } : {}),
          };
          return acc;
        },
        {} as Record<string, unknown>,
      ),
    },
    { status: httpStatus },
  );
}
