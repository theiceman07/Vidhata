import { describe, expect, it } from "vitest";
import { COVERAGE } from "./coverage";
import { CORPUS } from "./mock/corpus.mock";

describe("the fixed coverage text", () => {
  it("names the statutes the way the corpus does", () => {
    const labels = new Set(CORPUS.map((e) => e.label));
    expect(COVERAGE.statutory.filter((s) => s.includes("Act, "))).toHaveLength(2);
    for (const item of COVERAGE.statutory.filter((s) => s.includes("Act, "))) {
      expect(labels.has(item)).toBe(true);
    }
  });

  it("lists the six exclusions", () => {
    expect(COVERAGE.outOfScope).toHaveLength(6);
  });
});
