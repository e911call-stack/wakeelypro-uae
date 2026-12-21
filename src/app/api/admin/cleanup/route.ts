import { NextRequest, NextResponse } from "next/server";
import { requireFreshRole } from "@/lib/session-server";
import { cleanupExpiredOtpChallenges } from "@/lib/email-otp";
import { prisma } from "@/lib/db";
import { expireStaleUnpaidAppointments } from "@/lib/appointment-expiry";

export const runtime = "nodejs";

/**
 * F3 — Cleanup job for Vercel Cron + admin UI.
 *
 * Vercel Cron issues **GET** requests (see vercel.json: path /api/admin/cleanup,
 * schedule "0 3 * * *"). The old route exported only POST, so the nightly cron
 * got 405 and retention NEVER ran. Now:
 *   - GET  = cron path. Requires `Authorization: Bearer ${CRON_SECRET}`.
 *            Refused when CRON_SECRET is unset (no public trigger).
 *   - POST = admin-UI path (fresh ADMIN session) or the same bearer pattern
 *            (kept for backwards compatibility with the old instructions).
 *
 * The secret is compared with crypto.timingSafeEqual (the old `===` leaked
 * timing information about the secret prefix).
 *
 * Removes:
 *   - expired OtpChallenge rows (older than 7 days past expiry)
 *   - old Notification rows (older than 90 days)
 */

async function bearerMatchesCronSecret(req: NextRequest): Promise<"match" | "mismatch" | "no_bearer" | "secret_unset"> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return "no_bearer";
  const provided = auth.slice(7).trim();
  const expected = process.env.CRON_SECRET ?? "";
  if (!expected) return "secret_unset";
  if (provided.length !== expected.length) return "mismatch";
  const { timingSafeEqual } = await import("node:crypto");
  try {
    return timingSafeEqual(Buffer.from(provided, "utf-8"), Buffer.from(expected, "utf-8"))
      ? "match"
      : "mismatch";
  } catch {
    return "mismatch";
  }
}

async function runCleanup(): Promise<NextResponse> {
  const otpDeleted = await cleanupExpiredOtpChallenges();

  let notifDeleted = 0;
  try {
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const r = await prisma.notification.deleteMany({
      where: { createdAt: { lt: cutoff } },
    });
    notifDeleted = r.count;
  } catch (e) {
    console.warn("[cleanup] notification cleanup failed:", e instanceof Error ? e.message : String(e));
  }

  let appointmentsExpired = 0;
  try {
    appointmentsExpired = await expireStaleUnpaidAppointments();
  } catch (e) {
    console.warn("[cleanup] unpaid appointment expiry failed:", e instanceof Error ? e.message : String(e));
  }

  return NextResponse.json({
    ok: true,
    deleted: {
      otpChallenges: otpDeleted,
      notifications: notifDeleted,
    },
    expired: {
      unpaidAppointments: appointmentsExpired,
    },
  });
}

/** GET — the Vercel Cron entry point. Bearer-authenticated, CRON_SECRET required. */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const bearerState = await bearerMatchesCronSecret(req);
  if (bearerState === "secret_unset") {
    console.error("[cleanup] CRON_SECRET is not set — refusing to run the cron path. Set it in Vercel env vars (a long random string) so Vercel Cron can authenticate.");
    return NextResponse.json(
      { ok: false, error: "cron_secret_unset", detail: "Server has no CRON_SECRET configured; the cron path is disabled." },
      { status: 403 },
    );
  }
  if (bearerState === "match") return runCleanup();
  return NextResponse.json(
    { ok: false, error: "unauthorized", detail: "Expected Authorization: Bearer ${CRON_SECRET}." },
    { status: 401 },
  );
}

/** POST — the admin-UI path (fresh ADMIN session) or bearer (back-compat). */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const bearerState = await bearerMatchesCronSecret(req);
  if (bearerState === "match") return runCleanup();
  if (bearerState === "mismatch") {
    return NextResponse.json(
      { ok: false, error: "unauthorized", detail: "Invalid bearer token." },
      { status: 401 },
    );
  }
  // no_bearer / secret_unset → fall back to the admin session.
  try {
    await requireFreshRole("ADMIN");
    return runCleanup();
  } catch {
    // Not signed in as ADMIN (redirect throw lands here).
    return NextResponse.json(
      { ok: false, error: "unauthorized" },
      { status: 401 },
    );
  }
}
