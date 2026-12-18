import { describe, expect, it } from "vitest";
import {
  REVIEW_STATES,
  emptyFindingsLine,
  isSampleReview,
  readReviewState,
  showsUnverifiedLabel,
  reviewStateLine,
  type ReviewStateReading,
} from "@/lib/reviewState";

/** A sentence that claims the draft is fine. None of the review lines may say this. */
const CLAIMS_FINE = /(?:\bis|\bare|\bwas)\s+(?:clean|safe|verified|sound)\b|\bno issues\b|\ball clear\b|\bpassed\b/i;

/** True when any sentence claims the draft is fine. A sentence that says "not" is a denial, not a claim. */
function claimsFine(line: string): boolean {
  return line
    .split(/(?<=[.!?])\s+/)
    .some((sentence) => !/\bnot\b/i.test(sentence) && CLAIMS_FINE.test(sentence));
}

function reading(state: ReviewStateReading["state"], reason: string | null = null): ReviewStateReading {
  return { state, mode: "stub", reason };
}

describe("readReviewState", () => {
  it("claims nothing when the reply is missing or not an object", () => {
    for (const reply of [undefined, null, "reviewed", 7, []]) {
      expect(readReviewState(reply, 0)).toEqual({ state: "not_recorded", mode: "not_recorded", reason: null });
    }
  });

  it("claims nothing for a state it does not know", () => {
    expect(readReviewState({ state: "approved", mode: "real" }, 0).state).toBe("not_recorded");
    expect(readReviewState({ state: "", mode: "real" }, 3).state).toBe("not_recorded");
  });

  it("reads the findings on screen as the fact for reviewed replies", () => {
    expect(readReviewState({ state: "reviewed", mode: "real" }, 0).state).toBe("reviewed_no_findings");
    expect(readReviewState({ state: "reviewed_no_findings", mode: "real" }, 2).state).toBe("reviewed");
    expect(readReviewState({ state: "reviewed", mode: "real" }, 2).state).toBe("reviewed");
  });

  it("treats anything but exactly real as a sample", () => {
    expect(isSampleReview(readReviewState({ state: "reviewed", mode: "real" }, 1).mode)).toBe(false);
    for (const mode of ["stub", "REAL", "pipeline", 1, null, undefined]) {
      expect(isSampleReview(readReviewState({ state: "reviewed", mode }, 1).mode)).toBe(true);
    }
  });

  it("keeps a reason only for the two states that give one, as one clean line", () => {
    const failed = readReviewState({ state: "failed", reason: "The  provider\nis down <b>now</b>" }, 0);
    expect(failed.reason).toBe("The provider is down now");
    expect(readReviewState({ state: "reviewed", reason: "x" }, 1).reason).toBeNull();
    expect(readReviewState({ state: "failed", reason: "   " }, 0).reason).toBeNull();
    expect(readReviewState({ state: "failed", reason: 5 }, 0).reason).toBeNull();
  });

  it("bounds a long reason", () => {
    const long = readReviewState({ state: "could_not_verify", reason: "a".repeat(1000) }, 0).reason ?? "";
    expect(long.length).toBeLessThanOrEqual(240);
    expect(long.endsWith("…")).toBe(true);
  });
});

describe("who carries the Unverified label", () => {
  it("shows it only on an agent finding that no advocate has settled", () => {
    expect(showsUnverifiedLabel({ source: "pipeline", disposition: "pending" })).toBe(true);
  });

  it("does not show it on an advocate-added finding, in any state", () => {
    for (const disposition of ["pending", "confirmed", "overridden"]) {
      expect(showsUnverifiedLabel({ source: "advocate", disposition })).toBe(false);
    }
  });

  it("does not show it on a settled agent finding", () => {
    expect(showsUnverifiedLabel({ source: "pipeline", disposition: "confirmed" })).toBe(false);
    expect(showsUnverifiedLabel({ source: "pipeline", disposition: "overridden" })).toBe(false);
  });
});

describe("the words", () => {
  it("has a line for every state, and none claims the draft is fine", () => {
    for (const state of REVIEW_STATES) {
      expect(claimsFine(reviewStateLine(reading(state)))).toBe(false);
      expect(claimsFine(emptyFindingsLine(state))).toBe(false);
    }
  });

  it("the claim check itself catches a claim", () => {
    expect(claimsFine("The draft is clean.")).toBe(true);
    expect(claimsFine("No issues were found. A review passed.")).toBe(true);
    expect(claimsFine("This does not mean the draft is clean.")).toBe(false);
  });

  it("says plainly that no findings is not clean, safe or verified", () => {
    const line = reviewStateLine(reading("reviewed_no_findings"));
    expect(line).toContain("does not mean the draft is clean, safe or verified");
    expect(line).toContain("A legal expert has not vetted it");
  });

  it("says nothing was checked when the review failed", () => {
    expect(reviewStateLine(reading("failed", "The provider is down."))).toBe(
      "The review did not run, so nothing was checked. Reason: The provider is down.",
    );
  });

  it("says the review is incomplete when checks could not be completed", () => {
    expect(reviewStateLine(reading("could_not_verify"))).toContain("incomplete");
  });
});
