import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ReviewStateNotice } from "@/components/domain/review-state-notice";
import { SampleReviewBanner } from "@/components/domain/sample-review-banner";
import { UnverifiedLabel } from "@/components/document/unverified-label";
import { REVIEW_STATES, type ReviewStateReading } from "@/lib/reviewState";

// The shared Icon relies on the global React under this test runner.
vi.stubGlobal("React", React);

function notice(state: ReviewStateReading["state"], mode: ReviewStateReading["mode"], reason: string | null = null) {
  return renderToStaticMarkup(createElement(ReviewStateNotice, { reading: { state, mode, reason } }));
}

describe("the review screens' labels", () => {
  it("shows Unverified on a finding, with no tick", () => {
    const html = renderToStaticMarkup(createElement(UnverifiedLabel));
    expect(html).toContain("Unverified");
    expect(html).not.toMatch(/check|done|verified"/i);
  });

  it("carries the Sample review label on every stub state the server has recorded", () => {
    for (const state of REVIEW_STATES.filter((s) => s !== "not_recorded")) {
      expect(notice(state, "stub")).toContain("Sample review");
    }
  });

  it("carries no Sample review label on a real review, and none when nothing is recorded", () => {
    expect(notice("reviewed", "real")).not.toContain("Sample review");
    expect(notice("not_recorded", "not_recorded")).not.toContain("Sample review");
  });

  it("keeps a missing mode on the sample side once a state is recorded", () => {
    expect(notice("reviewed_no_findings", "not_recorded")).toContain("Sample review");
  });

  it("never reads no findings as clean, and shows the plain reason when a review failed", () => {
    const none = notice("reviewed_no_findings", "real");
    expect(none).toContain("does not mean the draft is clean, safe or verified");
    const failed = notice("failed", "real", "The provider is down.");
    expect(failed).toContain("nothing was checked");
    expect(failed).toContain("The provider is down.");
  });

  it("puts the Sample review label on the existing banner too", () => {
    expect(renderToStaticMarkup(createElement(SampleReviewBanner))).toContain("Sample review");
  });
});
