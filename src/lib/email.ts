import "server-only";

/**
 * Email delivery. Two providers are supported:
 *
 *   1. Resend (preferred). Set RESEND_API_KEY + RESEND_FROM.
 *   2. SMTP (fallback). Set SMTP_HOST/PORT/USER/PASS/FROM.
 *
 * If neither is configured, `sendEmail` throws — the OTP request route
 * catches and returns a 502. In local dev, set RESEND_API_KEY to a real key
 * OR set EMAIL_DEV_BYPASS=true to log the email body to the console instead
 * of sending it (useful for testing without a provider).
 */

export interface EmailAttachment {
  filename: string;
  /** Base64-encoded file content. */
  contentBase64: string;
  contentType?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
}

export async function sendEmail(msg: EmailMessage): Promise<void> {
  // Dev bypass: log instead of sending. Only honoured outside production.
  if (process.env.NODE_ENV !== "production" && process.env.EMAIL_DEV_BYPASS === "true") {
    console.log("[email:dev-bypass] to:", msg.to);
    console.log("[email:dev-bypass] subject:", msg.subject);
    console.log("[email:dev-bypass] body:", msg.text.slice(0, 200));
    return;
  }

  if (process.env.RESEND_API_KEY) {
    return sendViaResend(msg);
  }

  const smtpHost = process.env.SMTP_HOST;
  if (smtpHost) {
    return sendViaSmtp(msg);
  }

  throw new Error(
    "no_email_provider_configured — set RESEND_API_KEY (and RESEND_FROM) or SMTP_* env vars",
  );
}

async function sendViaResend(msg: EmailMessage): Promise<void> {
  const from = process.env.RESEND_FROM ?? "WakeelyPro <onboarding@resend.dev>";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [msg.to],
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      ...(msg.attachments && msg.attachments.length > 0
        ? {
            attachments: msg.attachments.map((a) => ({
              filename: a.filename,
              content: a.contentBase64,
            })),
          }
        : {}),
    }),
  });
  if (!r.ok) {
    const detail = await r.text().catch(() => "");
    throw new Error(`resend_http_${r.status}: ${detail.slice(0, 200)}`);
  }
}

async function sendViaSmtp(msg: EmailMessage): Promise<void> {
  // nodemailer is an optional dep — only required if SMTP_* env vars are set.
  // We import dynamically so the bundle doesn't include nodemailer when Resend
  // is the configured provider (most Vercel deploys).
  let nodemailer: any;
  try {
    // Use a string variable + require() so TypeScript doesn't try to resolve
    // the type at compile time. The runtime catch handles the missing-module
    // case with a friendly error.
    const moduleName = "nodemailer";
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    nodemailer = require(moduleName);
  } catch {
    throw new Error(
      "SMTP_HOST is set but `nodemailer` is not installed. Install it with `npm i nodemailer` or switch to RESEND_API_KEY.",
    );
  }

  const host = process.env.SMTP_HOST!;
  const port = parseInt(process.env.SMTP_PORT ?? "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM ?? "WakeelyPro <noreply@example.com>";

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
  });

  await transporter.sendMail({
    from,
    to: msg.to,
    subject: msg.subject,
    html: msg.html,
    text: msg.text,
    ...(msg.attachments && msg.attachments.length > 0
      ? {
          attachments: msg.attachments.map((a) => ({
            filename: a.filename,
            content: Buffer.from(a.contentBase64, "base64"),
            contentType: a.contentType,
          })),
        }
      : {}),
  });
}
