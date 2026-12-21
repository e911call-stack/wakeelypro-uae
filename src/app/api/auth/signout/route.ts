import { NextResponse } from "next/server";
import { destroySessionCookie } from "@/lib/auth";

export const runtime = "nodejs";

/**
 * Sign out endpoint. POST-only.
 *
 * The previous GET handler allowed CSRF via top-level navigation — a
 * malicious page could embed `<a href="/api/auth/signout">Logout</a>` and
 * silently log the user out. With SameSite=Lax cookies, top-level GETs
 * still carry the cookie, so the GET handler has been removed entirely.
 *
 * The frontend must call this via POST (fetch with same-origin credentials).
 */
export async function POST() {
  const headers = new Headers();
  headers.append("Set-Cookie", destroySessionCookie());

  return NextResponse.json({ ok: true }, { headers });
}
