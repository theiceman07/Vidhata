import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// What social platforms and search engines keep a copy of says nothing about
// vetting or advocates until the claim is confirmed in writing and #65 merges.
const read = (p: string) => readFileSync(p, "utf8");
const CLAIM = /vetted|legal expert|advocates? decide|names (the|its) source|unverified/i;

describe("copy that outside services keep", () => {
  it("keeps the vetting claim out of the social card and its alt text", () => {
    for (const p of ["lib/social-card.tsx", "app/opengraph-image.tsx", "app/twitter-image.tsx"]) {
      expect(read(p), p).not.toMatch(CLAIM);
    }
  });

  it("keeps it out of the description, Open Graph and Twitter text", () => {
    const layout = read("app/layout.tsx");
    const meta = layout.slice(layout.indexOf("export const metadata"), layout.indexOf("export const viewport"));
    expect(meta).not.toMatch(CLAIM);
    expect(read("app/(public)/pricing/page.tsx").split("export default")[0]).not.toMatch(CLAIM);
  });

  it("states the Freemium warning in full", () => {
    expect(read("lib/config/plans.ts")).toContain(
      "No legal expert reviews or signs off a Freemium draft. It is a starting point to negotiate from, not a document to sign.",
    );
  });
});
