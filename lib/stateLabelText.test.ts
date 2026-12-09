import { describe, expect, it } from "vitest";
import { stateText } from "@/components/document/state-label";

describe("the words for a document in review", () => {
  it("reads Under review to a client and Advocate review to an advocate", () => {
    expect(stateText("under_review")).toBe("Under review");
    expect(stateText("under_review", true)).toBe("Advocate review");
  });

  it("changes nothing else for an advocate", () => {
    expect(stateText("settled", true)).toBe(stateText("settled"));
    expect(stateText("pending_review", true)).toBe(stateText("pending_review"));
  });
});
