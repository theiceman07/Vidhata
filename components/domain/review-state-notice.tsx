import { Icon } from "@/components/shared/icon";
import { cn } from "@/lib/utils";
import {
  SAMPLE_REVIEW_LABEL,
  isSampleReview,
  reviewStateLine,
  type ReviewStateReading,
} from "@/lib/reviewState";

/**
 * One line that says what state the review is in. It is plain text with a quiet icon: no green,
 * no tick, and never a word that says the draft is clean, safe or verified. A stub review also
 * carries the "Sample review" label beside it.
 */
export function ReviewStateNotice({
  reading,
  className,
}: {
  reading: ReviewStateReading;
  className?: string;
}) {
  const sample = isSampleReview(reading.mode) && reading.state !== "not_recorded";
  const warn = reading.state === "could_not_verify" || reading.state === "failed";
  return (
    <div
      role="note"
      data-testid="review-state-notice"
      data-state={reading.state}
      className={cn(
        "flex flex-wrap items-start gap-x-3 gap-y-1 rounded-card border border-line bg-paper px-4 py-3 text-meta text-ink",
        warn && "border-move/40 bg-move-tint text-move-text",
        className,
      )}
    >
      <Icon name={warn ? "warning" : "info"} size={20} className="mt-0.5 shrink-0" />
      {sample && (
        <span
          data-testid="sample-review-label"
          className="shrink-0 rounded-full border border-dashed border-ink/60 bg-surface px-2.5 py-0.5 text-label font-medium text-ink"
        >
          {SAMPLE_REVIEW_LABEL}
        </span>
      )}
      <p className="min-w-0 flex-1">{reviewStateLine(reading)}</p>
    </div>
  );
}
