import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSessionCookie, sessionCookieOptions, SESSION_COOKIE_NAME } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkRateLimitAsync } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

// Sprint 4 (audit H4): Zod input validation
const Schema = z.object({
  role: z.enum(["CITIZEN", "LAWYER", "ADMIN"]),
  userId: z.string().min(1).max(100).optional(),
});

export async function POST(req: NextRequest) {
  // F13 hardening: 404 when ANY Vercel environment is detected (preview,
  // production) — not just NODE_ENV=production. Preview deploys share the
  // production DATABASE_URL in this project, so "dev mode" on Vercel would
  // otherwise mint sessions for real users.
  if (
    process.env.ENABLE_TEST_LOGIN !== "true" ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV !== undefined
  ) {
    return NextResponse.json({ error: "test_login_disabled" }, { status: 404 });
  }

  // Rate-limit this endpoint specifically. The bypass in checkRateLimitAsync()
  // only fires for keys starting with "test-login:" — other endpoints remain
  // fully rate-limited even when ENABLE_TEST_LOGIN=true.
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("x-real-ip")?.trim() ??
    "unknown";
  const rl = await checkRateLimitAsync(`test-login:${ip}`, { perMinute: 5, perHour: 20 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "rate_limited", retryAfter: rl.retryAfter },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter ?? 60) } },
    );
  }

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_role" }, { status: 400 });
  }
  const { role, userId } = parsed.data;

  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId } })
    : await prisma.user.findFirst({ where: { role: role as "CITIZEN" | "LAWYER" | "ADMIN" } });
  if (!user) {
    return NextResponse.json({ error: "user_not_found" }, { status: 404 });
  }

  let lawyerId: string | undefined;
  if (user.role === "LAWYER") {
    const profile = await prisma.lawyerProfile.findUnique({ where: { userId: user.id } });
    if (profile) lawyerId = profile.id;
  }

  const token = await createSessionCookie({
    id: user.id,
    name: user.name,
    role: user.role as "CITIZEN" | "LAWYER" | "ADMIN",
    phone: user.phone,
    email: user.email ?? undefined,
    lawyerId,
    // Site-gate claim: test-login users are seeded verified; without this
    // the middleware would bounce e2e sessions to /gate.
    isVerified: user.isVerified === true,
  });

  if (!token) {
    return NextResponse.json({ error: "token_creation_failed" }, { status: 500 });
  }

  await audit("auth.test_login_used", "User", user.id, {
    actorId: user.id,
    ok: true,
    ip,
    reasonCode: "test_login",
  }).catch(() => {});

  // Set the cookie HttpOnly instead of returning the raw token in JSON,
  // so an XSS can't exfiltrate the session token. Use the shared
  // sessionCookieOptions() so flags match the production login flow.
  const res = NextResponse.json({ ok: true, userId: user.id, name: user.name, role: user.role, lawyerId });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    ...sessionCookieOptions(),
    maxAge: 60 * 60, // 1 hour for test sessions (shorter than the 7-day prod cookie)
  });
  return res;
}
