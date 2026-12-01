import { describe, expect, it } from "vitest";
import { hasSampleFindings, splitStub } from "@/lib/sampleFindings";

describe("stub-mode sample findings", () => {
  it("strips the prefix and marks the finding as a sample", () => {
    expect(splitStub("[STUB] No notice period.")).toEqual({ text: "No notice period.", sample: true });
  });
  it("leaves a real finding untouched", () => {
    expect(splitStub("No notice period.")).toEqual({ text: "No notice period.", sample: false });
    expect(splitStub("Mentions [STUB] mid-text")).toEqual({ text: "Mentions [STUB] mid-text", sample: false });
  });
  it("detects any sample in a list", () => {
    expect(hasSampleFindings([{ sample: false }, {}])).toBe(false);
    expect(hasSampleFindings([{}, { sample: true }])).toBe(true);
    expect(hasSampleFindings(undefined)).toBe(false);
  });
});
