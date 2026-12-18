import { Icon } from "@/components/shared/icon";
import { SAMPLE_REVIEW_LABEL } from "@/lib/reviewState";

/** Shown whenever the findings on screen are the server's fixed samples (stub mode), not a review. */
export function SampleReviewBanner() {
  return (
    <div
      role="note"
      data-testid="sample-review-banner"
      className="flex items-start gap-3 border-b border-move/40 bg-move-tint px-5 py-4 text-body text-move-text md:px-8"
    >
      <Icon name="warning" size={24} className="mt-0.5 shrink-0" />
      <p className="max-w-4xl">
        <span
          data-testid="sample-review-label"
          className="mr-2 rounded-full border border-dashed border-move-text/60 bg-surface px-2.5 py-0.5 text-label font-medium"
        >
          {SAMPLE_REVIEW_LABEL}
        </span>
        <span className="font-semibold">Sample findings, not a real review.</span> The review service
        is in test mode, so these findings are fixed examples. Nothing in this contract was checked.
      </p>
    </div>
  );
}
