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

describe("client documents carry only a document-level sample flag", () => {
  it("never puts the stub marker or a per-finding sample flag in a client finding", async () => {
    const { clientFindingToScreen } = await import("@/lib/api/backend-findings");
    const { STUB_PREFIX } = await import("@/lib/sampleFindings");
    const f = clientFindingToScreen(
      { finding_id: "f1", origin: "agent", severity: "high", description: `${STUB_PREFIX}No notice period.`,
        status: "unreviewed" } as never,
      "01",
    );
    expect(f.description).toBe("No notice period.");
    expect(f.sample).toBe(true);
  });
});
