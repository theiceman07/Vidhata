import { cn } from "@/lib/utils";
import { UNVERIFIED_LABEL } from "@/lib/reviewState";

/**
 * Every finding carries this, whether the first pass or an advocate raised it. It is the
 * same quiet outline as the "Added by advocate" label, because it is a fact about the
 * finding and not a state, and it has no tick or green: nothing here is verified.
 */
export function UnverifiedLabel({ className }: { className?: string }) {
  return (
    <span
      data-testid="unverified-label"
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-dashed border-ink/50 px-2.5 py-0.5",
        "text-label font-medium text-muted-fg",
        className,
      )}
    >
      {UNVERIFIED_LABEL}
    </span>
  );
}
