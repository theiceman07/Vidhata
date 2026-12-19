import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Tejaswi, 18 Dec 2026: advocate-only pages never name the advocate either; a role label only.
 * The sign-off page's signer block is the sign-off record and is the one place a name stays.
 */
const FILES = [
  "components/document/finding-detail.tsx",
  "app/(lawyer)/review/[id]/page.tsx",
  "lib/noteAccess.ts",
  "lib/findings.ts",
];

describe("advocate-only pages", () => {
  for (const f of FILES) {
    it(`${f} prints no advocate name`, () => {
      const src = readFileSync(f, "utf8");
      expect(src).not.toMatch(/Held by \$\{/);
      expect(src).not.toMatch(/requestedBy\}, advocate/);
      expect(src).not.toMatch(/Signed off by \{doc\.advocate/);
    });
  }
  it("uses role labels in the five places", () => {
    expect(readFileSync("components/document/finding-detail.tsx", "utf8")).toContain('"Advocate"');
    expect(readFileSync("app/(lawyer)/review/[id]/page.tsx", "utf8")).toContain("Held by another advocate");
    expect(readFileSync("app/(lawyer)/review/[id]/page.tsx", "utf8")).toContain("Signed off by an advocate");
    expect(readFileSync("lib/noteAccess.ts", "utf8")).toContain("Held by another advocate");
    expect(readFileSync("lib/findings.ts", "utf8")).toContain("Held by another advocate");
  });
});
