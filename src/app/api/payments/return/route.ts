import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/payments/server";

export const runtime = "nodejs";

// PUBLIC endpoint — the gateway redirects the customer's browser here
// after checkout (PayTabs/Telr return URL, usually a POST). It carries no
// state and trusts nothing: it only 303-redirects to the in-app payments
// page, where the server-rendered status (set by the verified callback,
// never by this redirect) is shown.
function redirectToPayments() {
  return NextResponse.redirect(`${siteOrigin()}/app/payments`, { status: 303 });
}

export async function POST() {
  return redirectToPayments();
}

export async function GET() {
  return redirectToPayments();
}
