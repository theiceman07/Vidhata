import { describe, expect, it } from "vitest";
import { lifecycle, stageCaption, stageNote, type LifecycleSource } from "@/components/document/provenance";

const screened: LifecycleSource = {
  status: "pending_review",
  createdAt: "2026-12-06T05:00:00Z",
  claimedAt: null,
  signOff: null,
  findingCount: 0,
  checklist: { done: 0, total: 0 },
};

describe("the first-pass line on a list row", () => {
  it("states the count where the count is known", () => {
    expect(lifecycle(screened)[0].detail).toBe("First pass · 0 findings raised");
    expect(lifecycle({ ...screened, findingCount: 2 })[0].detail).toBe("First pass · 2 findings raised");
  });

  it("does not state a count where the list carries none", () => {
    expect(lifecycle(screened, false)[0].detail).toBe("First pass done");
  });
});

describe("the execution line where no steps are listed", () => {
  const signedOff: LifecycleSource = { ...screened, status: "settled", checklist: { done: 0, total: 0 } };

  it("does not say 0 of 0 steps", () => {
    const executed = lifecycle(signedOff)[3];
    expect(executed.detail).toBeNull();
    expect(stageCaption(signedOff)).toBe("Signed off");
    expect(stageNote(signedOff, executed)).toBe("No steps listed");
  });

  it("still states the steps where there are some", () => {
    const withSteps: LifecycleSource = { ...signedOff, checklist: { done: 1, total: 3 } };
    expect(lifecycle(withSteps)[3].detail).toBe("1 of 3 steps complete");
    expect(stageCaption(withSteps)).toBe("Signed off · 1 of 3 steps done");
    expect(stageNote(withSteps, lifecycle(withSteps)[3])).toBe("1 of 3 steps");
  });
});
