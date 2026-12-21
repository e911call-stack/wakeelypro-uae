import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button } from "@/components/ui/button";

/**
 * Regression: <Button asChild> with a single element child threw
 * "Slot failed to slot onto its children" in production (/admin/contracts).
 * Button always rendered {icon}{children}{iconEnd} as three children, which
 * Radix Slot rejects. asChild must forward exactly one child element.
 */
describe("Button asChild", () => {
  it("renders its single child element (a link) without throwing", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        Button,
        { asChild: true, variant: "outline" },
        React.createElement("a", { href: "/admin/contracts/templates" }, "Templates"),
      ),
    );
    expect(html).toContain('<a');
    expect(html).toContain('href="/admin/contracts/templates"');
    expect(html).toContain("Templates");
    expect(html).toContain("inline-flex");
  });

  it("still renders a real <button> when asChild is not set", () => {
    const html = renderToStaticMarkup(React.createElement(Button, null, "Save"));
    expect(html).toContain("<button");
    expect(html).toContain("Save");
  });
});
