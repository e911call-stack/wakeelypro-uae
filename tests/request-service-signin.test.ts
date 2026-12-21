import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { contactFromAccount, isPlaceholderPhone } from "@/lib/service-request-contact";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("placeholder phone numbers", () => {
  it("treats the email-based placeholder and empty values as no phone", () => {
    expect(isPlaceholderPhone("email-hamad@kafeely.com")).toBe(true);
    expect(isPlaceholderPhone("")).toBe(true);
    expect(isPlaceholderPhone(null)).toBe(true);
    expect(isPlaceholderPhone("+971591234567")).toBe(false);
  });

  it("never prefills the placeholder into the phone field", () => {
    const c = contactFromAccount({ name: "Hamad", email: "h@x.com", phone: "email-h@x.com" });
    expect(c.phone).toBe("");
    expect(c.email).toBe("h@x.com");
    const real = contactFromAccount({ name: "Hamad", email: "h@x.com", phone: "+971591234567" });
    expect(real.phone).toBe("+971591234567");
  });
});

describe("service requests require sign-in", () => {
  const route = read("src/app/api/service-requests/route.ts");
  const page = read("src/app/request-service/page.tsx");
  const form = read("src/components/service-request-form.tsx");

  it("API returns 401 without a session and uses the account email", () => {
    expect(route).toContain("verifySessionStrict");
    expect(route).toContain('"auth_required"');
    expect(route).toMatch(/status: 401/);
    expect(route).toContain("email: account.email");
  });

  it("the request page sends visitors to sign in and returns them here", () => {
    expect(page).toContain("/gate?callbackUrl=");
    expect(page).toContain("!session");
  });

  it("the email field is read-only, linked to the account", () => {
    expect(form).toContain("readOnly");
  });
});
