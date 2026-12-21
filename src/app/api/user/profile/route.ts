import {NextRequest, NextResponse} from "next/server";
import {z} from "zod";
import {prisma} from "@/lib/db";
import {requireSession} from "@/lib/session-server";
import {handleApiError} from "@/lib/api-error";
import {enforceRateLimit} from "@/lib/rate-limit";
import {audit} from "@/lib/audit";
import {sendEmailOtp, verifyEmailOtp} from "@/lib/email-otp";

export const runtime = "nodejs";

const Schema = z.object({
  name: z.string().min(2, "name_too_short").max(120, "name_too_long").trim().optional(),
  email: z.string().email("invalid_email").optional().or(z.literal("").transform(() => null)),
  phone: z.string().max(30).optional().or(z.literal("").transform(() => null)),
  language: z.enum(["ar", "en"]).optional(),
});

const ConfirmSchema = z.object({
  email: z.string().email("invalid_email"),
  code: z.string().regex(/^\d{6}$/, "invalid_code"),
  currentCode: z.string().regex(/^\d{6}$/, "invalid_code").optional(),
});

const normalizeEmail = (e: string) => e.trim().toLowerCase();

// Both codes are bound to this account AND this target address, so a code
// approved for one change can't be replayed for another.
const currentKey = (userId: string, newEmail: string) => `email-change-current:${userId}:${newEmail}`;
const newKey = (userId: string, newEmail: string) => `email-change-new:${userId}:${newEmail}`;

/**
 * PATCH /api/user/profile
 *
 * Updates the authenticated user's profile fields. Only the fields present
 * in the body are updated — omitted fields are left untouched.
 *
 * EMAIL CHANGES NEED TWO CODES. Email is the login identifier, so a changed
 * address is NOT saved here. One 6-digit code goes to the CURRENT address
 * (proves the account owner approves) and one to the NEW address (proves it is
 * reachable). The response is 202 with `verificationSent: true`, and the change
 * is applied only by PUT with both codes. A code to the new address alone does
 * not protect the account: whoever holds a stolen session picks that address.
 *
 * Security: scoped to session.id. Role, isVerified, sessionVersion, staffRole,
 * revokedAt are NOT editable here (those are admin-only fields).
 */
export async function PATCH(req: NextRequest) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, { bucket: "profile-update", identity: session.id, perMinute: 5, perHour: 30 });
    if (denied) return denied;
    const body = await req.json();
    const parsed = Schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "invalid_request" },
        { status: 400 },
      );
    }

    const before = await prisma.user.findUnique({
      where: { id: session.id },
      select: { name: true, email: true, phone: true, language: true },
    });
    if (!before) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    // Clearing the email would make the account unreachable by login.
    if (parsed.data.email === null && before.email) {
      return NextResponse.json({ error: "email_required" }, { status: 400 });
    }

    // The editor sends the email on every save, so only a REAL change triggers
    // verification. Unchanged email is simply ignored.
    const emailChanging =
      typeof parsed.data.email === "string" &&
      normalizeEmail(parsed.data.email) !== normalizeEmail(before.email ?? "");
    const newEmail = emailChanging ? normalizeEmail(parsed.data.email as string) : null;

    // Build the update data — only include fields that were provided.
    const updateData: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
    if (parsed.data.phone !== undefined) updateData.phone = parsed.data.phone;
    if (parsed.data.language !== undefined) updateData.language = parsed.data.language;

    if (Object.keys(updateData).length === 0 && !newEmail) {
      return NextResponse.json({ error: "no_fields_to_update" }, { status: 400 });
    }

    // Check phone uniqueness if phone is being changed.
    if (parsed.data.phone !== undefined && parsed.data.phone !== null) {
      const existing = await prisma.user.findUnique({
        where: { phone: parsed.data.phone },
        select: { id: true },
      });
      if (existing && existing.id !== session.id) {
        return NextResponse.json({ error: "phone_in_use" }, { status: 409 });
      }
    }

    let verificationSent = false;
    let devCode: string | undefined;
    let currentDevCode: string | undefined;
    let currentCodeRequired = false;
    if (newEmail) {
      const existing = await prisma.user.findUnique({
        where: { email: newEmail },
        select: { id: true },
      });
      if (existing && existing.id !== session.id) {
        return NextResponse.json({ error: "email_in_use" }, { status: 409 });
      }

      // Limit code sends per target address, on top of the per-user limit above.
      const sendDenied = await enforceRateLimit(req, {
        bucket: "email-change-send",
        identity: newEmail,
        perMinute: 2,
        perHour: 5,
      });
      if (sendDenied) return sendDenied;

      const role = session.role === "LAWYER" ? "LAWYER" : "CITIZEN";
      const sendFailure = (sent: { error?: string; providerError?: string }) =>
        NextResponse.json(
          { error: sent.error === "not_configured" ? "not_configured" : "send_failed", providerError: sent.providerError },
          { status: sent.error === "not_configured" ? 500 : 502 },
        );

      if (before.email) {
        // Per-account limit, so changing the target address can't flood the owner.
        const ownerDenied = await enforceRateLimit(req, {
          bucket: "email-change-send-owner",
          identity: session.id,
          perMinute: 2,
          perHour: 5,
        });
        if (ownerDenied) return ownerDenied;

        const sentCurrent = await sendEmailOtp(before.email, {
          role,
          purpose: {
            key: currentKey(session.id, newEmail),
            subject: "تأكيد تغيير البريد — WakeelyPro / Confirm your email change",
            message:
              `طُلب تغيير البريد الإلكتروني لحسابك إلى ${newEmail}. أدخل الرمز فقط إذا كنت أنت من طلب ذلك.\n` +
              `Someone asked to change the email on your WakeelyPro account to ${newEmail}. ` +
              "Enter this code only if it was you. If it was not, do not share the code and contact support.",
          },
        });
        if (!sentCurrent.ok) return sendFailure(sentCurrent);
        currentDevCode = process.env.NODE_ENV === "production" ? undefined : sentCurrent.devCode;
        currentCodeRequired = true;
      }

      const sent = await sendEmailOtp(newEmail, {
        role,
        purpose: {
          key: newKey(session.id, newEmail),
          subject: "تأكيد بريدك الجديد — WakeelyPro / Verify your new email",
          message:
            "أدخل هذا الرمز لتأكيد بريدك الإلكتروني الجديد.\n" +
            "Enter this code to verify your new WakeelyPro email address.",
        },
      });
      if (!sent.ok) return sendFailure(sent);
      verificationSent = true;
      // Dev-only convenience, mirrors /api/auth/email-otp/request. Never set in production.
      devCode = process.env.NODE_ENV === "production" ? undefined : sent.devCode;
    }

    const updated = Object.keys(updateData).length > 0
      ? await prisma.user.update({
          where: { id: session.id },
          data: updateData,
          select: { id: true, name: true, email: true, phone: true, language: true, role: true, isVerified: true },
        })
      : await prisma.user.findUniqueOrThrow({
          where: { id: session.id },
          select: { id: true, name: true, email: true, phone: true, language: true, role: true, isVerified: true },
        });

    await audit("user.profile_updated", "User", session.id, {
      actorId: session.id,
      ok: true,
      reasonCode: "self_update",
      before: before as unknown as Record<string, unknown>,
      after: { ...updateData },
    }).catch(() => {});

    const user = {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      language: updated.language,
      // Keep the client session store complete: profile-editor replaces its
      // stored user with this object, so role/isVerified must not be dropped.
      role: updated.role,
      isVerified: updated.isVerified === true,
      lawyerId: session.lawyerId,
    };

    if (verificationSent) {
      return NextResponse.json(
        { ok: true, verificationSent: true, pendingEmail: newEmail, currentCodeRequired, devCode, currentDevCode, user },
        { status: 202 },
      );
    }
    return NextResponse.json({ ok: true, user });
  } catch (e: unknown) {
    return handleApiError("user:profile", e);
  }
}

/**
 * PUT /api/user/profile
 *
 * Completes an email change: { email, code, currentCode }. `code` was sent to
 * the new address and `currentCode` to the address now on the account
 * (not needed if the account has none). Both are single-use and
 * attempt-limited, using the same OTP store as login.
 */
export async function PUT(req: NextRequest) {
  try {
    const session = await requireSession();
    const denied = await enforceRateLimit(req, {
      bucket: "email-change-confirm",
      identity: session.id,
      perMinute: 5,
      perHour: 20,
    });
    if (denied) return denied;

    const parsed = ConfirmSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    }
    const newEmail = normalizeEmail(parsed.data.email);

    const before = await prisma.user.findUnique({
      where: { id: session.id },
      select: { email: true },
    });
    if (!before) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    if (before.email && !parsed.data.currentCode) {
      return NextResponse.json({ error: "current_code_required" }, { status: 400 });
    }

    // The owner's approval is checked first; the new-address code is not even
    // looked at without it.
    const checks: Array<[string, string]> = [];
    if (before.email) checks.push([currentKey(session.id, newEmail), parsed.data.currentCode as string]);
    checks.push([newKey(session.id, newEmail), parsed.data.code]);

    for (const [key, code] of checks) {
      const outcome = await verifyEmailOtp(key, code);
      if (!outcome.ok) {
        await audit("user.email_change_failed", "User", session.id, {
          actorId: session.id,
          ok: false,
          reasonCode: outcome.error,
        }).catch(() => {});
        return NextResponse.json(
          { error: outcome.error === "locked" ? "too_many_attempts" : "invalid_code" },
          { status: outcome.error === "locked" ? 423 : 400 },
        );
      }
    }

    // Re-check uniqueness: the address may have been taken since the code was sent.
    const existing = await prisma.user.findUnique({
      where: { email: newEmail },
      select: { id: true },
    });
    if (existing && existing.id !== session.id) {
      return NextResponse.json({ error: "email_in_use" }, { status: 409 });
    }

    const updated = await prisma.user.update({
      where: { id: session.id },
      data: { email: newEmail },
      select: { id: true, name: true, email: true, phone: true, language: true },
    });

    await audit("user.email_changed", "User", session.id, {
      actorId: session.id,
      ok: true,
      reasonCode: "email_verified",
      before: { email: before.email },
      after: { email: newEmail },
    }).catch(() => {});

    return NextResponse.json({ ok: true, user: updated });
  } catch (e: unknown) {
    return handleApiError("user:profile-email", e);
  }
}
