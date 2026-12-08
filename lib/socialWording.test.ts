import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// What social platforms and search engines keep a copy of says nothing about
// vetting, advocates or legal experts until the claim is confirmed in writing.
const read = (p: string) => readFileSync(p, "utf8");
const CLAIM = /vetted|verified|legal expert|advocates? (decide|sign)|signed off|names (the|its) source|(with|and) its source|unverified/i;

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
  });

  it("keeps it out of the page descriptions search engines show", () => {
    for (const p of ["pricing", "contracts", "sample"]) {
      const src = read(`app/(public)/${p}/page.tsx`);
      const head = src.slice(src.indexOf("export const metadata"), src.indexOf("export const metadata") + 700).split("\n\n")[0];
      expect(head, p).not.toMatch(CLAIM);
    }
  });
});
