import { afterEach, describe, expect, it, vi } from "vitest";
import { showUnverifiedRuleBadge } from "./rules";

afterEach(() => vi.unstubAllEnvs());
const demo = () => vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", "1");

describe("the unverified rule badge", () => {
  it("is never shown without the demo flag", () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DEMO", "");
    expect(showUnverifiedRuleBadge({ source: "pipeline" })).toBe(false);
  });
  it("marks a pipeline finding whose rule is not recorded as verified", () => {
    demo();
    expect(showUnverifiedRuleBadge({ source: "pipeline" })).toBe(true);
    expect(showUnverifiedRuleBadge({ source: "pipeline", ruleVerified: false })).toBe(true);
  });
  it("marks a finding whose source is not known", () => {
    demo();
    expect(showUnverifiedRuleBadge({})).toBe(true);
  });
  it("leaves off a finding whose rule is verified", () => {
    demo();
    expect(showUnverifiedRuleBadge({ source: "pipeline", ruleVerified: true })).toBe(false);
  });
  it("leaves off a finding the advocate added, which has no rule behind it", () => {
    demo();
    expect(showUnverifiedRuleBadge({ source: "advocate" })).toBe(false);
  });
});
