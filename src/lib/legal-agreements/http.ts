import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AgreementError } from "./service";
import { handleApiError, rethrowNextControlFlowErrors } from "@/lib/api-error";

/** Map service/zod errors to JSON responses (404-style, no existence leaks). */
export function handleAgreementError(scope: string, e: unknown): NextResponse {
  rethrowNextControlFlowErrors(e);
  if (e instanceof AgreementError) {
    return NextResponse.json(
      { error: e.code, message: e.message },
      { status: e.status },
    );
  }
  if (e instanceof ZodError) {
    return NextResponse.json(
      { error: "invalid_request", message: "البيانات المدخلة غير صالحة", issues: e.issues.slice(0, 5) },
      { status: 400 },
    );
  }
  return handleApiError(scope, e);
}

export function noStoreJson(body: unknown, status = 200): NextResponse {
  const res = NextResponse.json(body, { status });
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}
