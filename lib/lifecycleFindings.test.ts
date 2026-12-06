import { describe, expect, it } from "vitest";
import { lifecycle, type LifecycleSource } from "@/components/document/provenance";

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
