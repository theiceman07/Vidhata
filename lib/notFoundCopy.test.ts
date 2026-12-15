import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Tejaswi, 15 Dec 2026: the 404 page links to the sample, and the sample is not a settled document. */
describe("404 page link to the sample", () => {
  const src = readFileSync(path.resolve(__dirname, "../app/not-found.tsx"), "utf8");
  it("says sample document", () => {
    expect(src).toContain("See a sample document");
  });
  it("does not call the sample a settled document", () => {
    expect(src).not.toMatch(/settled document/i);
  });
});
