// ---------------------------------------------------------------------------
// Service request (manual). A visitor asks for a specific legal service; the
// request is emailed to the team with the contact details. No AI intake.
// ---------------------------------------------------------------------------
import { z } from "zod";

/** Where service requests are delivered. */
export const SERVICE_REQUEST_INBOX = "support@wakeelypro.ae";

export const ServiceRequestSchema = z.object({
  serviceTitle: z.string().trim().min(2).max(200),
  serviceRef: z.string().trim().max(100).optional().default(""),
  name: z.string().trim().min(2, "name").max(100),
  email: z.string().trim().email("email").max(200),
  phone: z
    .string()
    .trim()
    .min(6, "phone")
    .max(20)
    .regex(/^\+?[0-9 ()-]+$/, "phone"),
  details: z.string().trim().max(3000).optional().default(""),
  locale: z.enum(["ar", "en"]).default("ar"),
});

export type ServiceRequestInput = z.infer<typeof ServiceRequestSchema>;

/** Plain-text and HTML email for the team. Escapes user input for HTML. */
export function buildServiceRequestEmail(
  r: ServiceRequestInput,
  submittedAt: Date = new Date(),
): { subject: string; text: string; html: string } {
  const subject = `طلب خدمة: ${r.serviceTitle}`;
  const when = submittedAt.toISOString();
  const rows: [string, string][] = [
    ["الخدمة / Service", r.serviceTitle],
    ["الرمز / Reference", r.serviceRef || "—"],
    ["الاسم / Name", r.name],
    ["البريد / Email", r.email],
    ["الهاتف / Phone", r.phone],
    ["اللغة / Language", r.locale],
    ["التاريخ / Submitted", when],
  ];
  const text = [
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    "تفاصيل الطلب / Details:",
    r.details || "—",
  ].join("\n");
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const html = `<div dir="rtl" style="font-family:sans-serif">
<h2>${esc(subject)}</h2>
<table cellpadding="6" style="border-collapse:collapse">
${rows.map(([k, v]) => `<tr><td style="border:1px solid #ddd;font-weight:bold">${esc(k)}</td><td style="border:1px solid #ddd">${esc(v)}</td></tr>`).join("\n")}
</table>
<h3>تفاصيل الطلب / Details</h3>
<p style="white-space:pre-wrap">${esc(r.details || "—")}</p>
</div>`;
  return { subject, text, html };
}
