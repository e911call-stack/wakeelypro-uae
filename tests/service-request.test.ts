import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ServiceRequestSchema, buildServiceRequestEmail, SERVICE_REQUEST_INBOX } from "../src/lib/service-request";

const base = {
  serviceTitle: "توكيل رسمي",
  serviceRef: "poa-notary",
  name: "Sara Ahmad",
  email: "sara@example.com",
  phone: "+971 79 123 4567",
  details: "I need a POA for property sale.",
  locale: "en" as const,
};

describe("service request validation", () => {
  it("accepts a complete request", () => {
    expect(ServiceRequestSchema.safeParse(base).success).toBe(true);
  });

  it("rejects an invalid email", () => {
    const r = ServiceRequestSchema.safeParse({ ...base, email: "not-an-email" });
    expect(r.success).toBe(false);
  });

  it("rejects a phone number with letters", () => {
    expect(ServiceRequestSchema.safeParse({ ...base, phone: "call me now" }).success).toBe(false);
  });

  it("rejects a missing service title", () => {
    expect(ServiceRequestSchema.safeParse({ ...base, serviceTitle: "" }).success).toBe(false);
  });
});

describe("service request email", () => {
  const msg = buildServiceRequestEmail(ServiceRequestSchema.parse(base), new Date("2026-12-19T10:00:00Z"));

  it("is titled with the specific service", () => {
    expect(msg.subject).toContain("توكيل رسمي");
  });

  it("contains the contact details and details", () => {
    expect(msg.text).toContain("sara@example.com");
    expect(msg.text).toContain("+971 79 123 4567");
    expect(msg.text).toContain("I need a POA for property sale.");
  });

  it("escapes user HTML in the HTML body", () => {
    const evil = buildServiceRequestEmail(
      ServiceRequestSchema.parse({ ...base, details: "<script>alert(1)</script>" }),
    );
    expect(evil.html).not.toContain("<script>");
    expect(evil.html).toContain("&lt;script&gt;");
  });

  it("is sent to the team inbox", () => {
    expect(SERVICE_REQUEST_INBOX).toBe("support@wakeelypro.ae");
  });
});

describe("services pages use the request form, not prices or AI intake", () => {
  const read = (p: string) => readFileSync(path.join(__dirname, "..", p), "utf8");

  it.each(["src/app/services/page.tsx", "src/app/services/[slug]/page.tsx"])(
    "%s shows no prices",
    (p) => {
      const src = read(p);
      expect(src).not.toContain("priceAed");
      expect(src).not.toMatch(/\bAED\b/);
    },
  );

  it.each(["src/app/services/[slug]/page.tsx", "src/app/expats/page.tsx", "src/app/expats/[slug]/page.tsx"])(
    "%s does not send users to the AI intake",
    (p) => {
      expect(read(p)).not.toContain('"/intake"');
    },
  );

  it("service detail links to the request form", () => {
    expect(read("src/app/services/[slug]/page.tsx")).toContain("/request-service?ref=");
  });
});
