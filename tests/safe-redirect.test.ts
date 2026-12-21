import { describe, it, expect } from "vitest";
import { safeRedirectPath } from "../src/lib/safe-redirect";

describe("safeRedirectPath (audit H3)", () => {
  it("accepts same-origin paths, including ones an allowlist would miss", () => {
    expect(safeRedirectPath("/dashboard")).toBe("/dashboard");
    expect(safeRedirectPath("/lawyer/dashboard")).toBe("/lawyer/dashboard");
    expect(safeRedirectPath("/services/family?x=1#top")).toBe("/services/family?x=1#top");
  });

  it.each([
    "https://evil.example",
    "http://evil.example/path",
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "evil.example",
    "/ok\r\nLocation: https://evil.example",
    "/ok\u0000",
    "",
    "   ",
  ])("rejects %j", (bad) => {
    expect(safeRedirectPath(bad)).toBeNull();
  });

  it("rejects redirects back into /auth/ to avoid loops", () => {
    expect(safeRedirectPath("/auth/login")).toBeNull();
  });

  it("returns the fallback for nullish / non-string input", () => {
    expect(safeRedirectPath(null, "/dashboard")).toBe("/dashboard");
    expect(safeRedirectPath(undefined, "/dashboard")).toBe("/dashboard");
    expect(safeRedirectPath("https://evil.example", "/dashboard")).toBe("/dashboard");
  });

  it("rejects absurdly long values", () => {
    expect(safeRedirectPath("/" + "a".repeat(3000))).toBeNull();
  });
});
