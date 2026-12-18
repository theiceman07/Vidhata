import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Tejaswi, 14 Dec 2026: "Vetted by a legal expert" must not be producible anywhere in the frontend
 * until the backend sends a record of who vetted the draft, when, and which version. Nothing is
 * called verified, so the old fallback label must not appear either.
 * Tejaswi, 18 Dec 2026: the signed-off label reads exactly "Vetted by a legal expert", and only where
 * a real sign-off record exists. So the one place that can print it is components/domain/reviewed-label.tsx,
 * which prints nothing without the record (see lib/reviewedLabel.test.ts). Everywhere else it stays barred.
 */
const root = path.resolve(__dirname, "..");
const SOURCES = ["app", "components", "lib"];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const all = SOURCES.flatMap((d) => files(path.join(root, d))).map((f) => ({ f, text: readFileSync(f, "utf8") }));

describe("label wording the frontend can produce", () => {
  it("never says a draft is vetted by a legal expert", () => {
    // "yet to be vetted" (the pilot label) and "not yet vetted" (a plain statement) are allowed; the vetted label is not.
    const hits = all
      .filter(({ text }) => /(?<!yet to be |not yet )\bvetted by a legal expert/i.test(text))
      .map(({ f }) => path.relative(root, f))
      .filter((f) => f !== path.join("components", "domain", "reviewed-label.tsx"));
    expect(hits).toEqual([]);
  });

  it("never says the clause library is verified", () => {
    const hits = all.filter(({ text }) => /verified clause library/i.test(text)).map(({ f }) => path.relative(root, f));
    expect(hits).toEqual([]);
  });
});
