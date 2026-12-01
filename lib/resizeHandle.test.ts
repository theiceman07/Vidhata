import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResizeHandle } from "@/components/document/resize-handle";

// The tests compile JSX the classic way, which looks for React in scope (see clientScreens.test.ts).
(globalThis as { React?: typeof React }).React = React;

describe("the resize handle", () => {
  it("is a focusable separator with a value and an orientation", () => {
    const html = renderToStaticMarkup(
      createElement(ResizeHandle, {
        orientation: "vertical",
        label: "Resize the clauses column",
        sign: 1,
        watch: () => [],
        measure: () => 264,
        limits: () => ({ min: 200, max: 480 }),
        onChange: () => {},
        onReset: () => {},
      }),
    );
    expect(html).toContain('role="separator"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain('aria-label="Resize the clauses column"');
    expect(html).toContain("aria-valuenow");
  });
});
