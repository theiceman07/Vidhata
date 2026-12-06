import { describe, expect, it } from "vitest";
import { lawyerFindingSchema, lawyerFindingToScreen } from "./backend-findings";

const agent = {
  finding_id: "11111111-1111-4111-8111-111111111111",
  origin: "agent",
  layer: "STATUTORY",
  severity: "high",
  description: "Synthetic finding.",
  citation: "Synthetic citation",
  status: "overridden",
  advocate_notes: "Synthetic note.",
  adjudicated_at: "2026-12-05T10:00:00Z",
};
const read = (extra: object, row: object = agent) =>
  lawyerFindingToScreen(lawyerFindingSchema.parse({ ...row, ...extra }), "01");
const earlier = { advocate_id: "a", name: "Test Advocate", you: false };

describe("who decided a finding", () => {
  it("keeps an earlier advocate's decision open, with their note", () => {
    const f = read({ decided_by: earlier, needs_your_decision: true });
    expect(f).toMatchObject({ disposition: "pending", resolvedAt: null, overrideNote: "Synthetic note.", needsYourDecision: true });
    expect(f.decidedBy).toEqual({ name: "Test Advocate", you: false });
  });
  it("reads this advocate's own decision as made", () => {
    const f = read({ decided_by: { ...earlier, you: true }, needs_your_decision: false });
    expect(f.disposition).toBe("overridden");
  });
  it("reopens a finding an earlier advocate added", () => {
    const row = { finding_id: agent.finding_id, origin: "advocate", severity: "low", description: "Synthetic." };
    expect(read({ decided_by: earlier, needs_your_decision: true }, row).disposition).toBe("pending");
    expect(read({}, row).disposition).toBe("confirmed");
  });
  it("reads a reply without the fields as before", () => {
    const f = read({});
    expect(f.disposition).toBe("overridden");
    expect(f.decidedBy).toBeUndefined();
  });
});
