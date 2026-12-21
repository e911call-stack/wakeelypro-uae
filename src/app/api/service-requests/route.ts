import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/email";
import { prisma } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { verifySessionStrict } from "@/lib/session-server";
import { isPlaceholderPhone } from "@/lib/service-request-contact";
import { ServiceRequestSchema, SERVICE_REQUEST_INBOX, buildServiceRequestEmail } from "@/lib/service-request";

export const runtime = "nodejs";

/**
 * Service requests are for registered users only. The contact email is the
 * account's own email; a real phone number is saved to the account when it
 * was missing.
 */
export async function POST(req: Request) {
  const session = await verifySessionStrict();
  if (!session) return NextResponse.json({ error: "auth_required" }, { status: 401 });

  const limited = await enforceRateLimit(req, {
    bucket: "service-request",
    perMinute: 3,
    perHour: 10,
  });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = ServiceRequestSchema.safeParse(body);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.message ?? "invalid";
    return NextResponse.json({ error: "validation_failed", field }, { status: 400 });
  }

  const account = await prisma.user.findUnique({
    where: { id: session.id },
    select: { name: true, email: true, phone: true },
  });
  if (!account || !account.email) return NextResponse.json({ error: "auth_required" }, { status: 401 });

  const data = { ...parsed.data, email: account.email, name: parsed.data.name };

  if (isPlaceholderPhone(account.phone) && !isPlaceholderPhone(data.phone)) {
    try {
      await prisma.user.update({ where: { id: session.id }, data: { phone: data.phone } });
    } catch {
      return NextResponse.json({ error: "phone_in_use", field: "phone" }, { status: 409 });
    }
  }

  const msg = buildServiceRequestEmail(data);
  try {
    await sendEmail({ to: SERVICE_REQUEST_INBOX, subject: msg.subject, text: msg.text, html: msg.html });
  } catch (e) {
    console.error("[service-request] email failed", e);
    return NextResponse.json({ error: "send_failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
