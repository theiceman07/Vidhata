import { Icon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ComponentProps } from "react";

/**
 * A button that is locked until something is done, and says what. A disabled button gets no hover,
 * so the reason is shown beside it as text, set as its description for a screen reader, and also
 * put on the wrapper as a tooltip; the lock icon makes it read as locked and not broken. Unlocked,
 * it is a plain button and nothing is added.
 */
export function LockedAction({
  locked,
  reason,
  describedById,
  className,
  children,
  ...props
}: {
  locked: boolean;
  /** Why it is locked, as a short fact ("2 findings open"). */
  reason: string;
  /** Id for the reason text, so the button can point at it. */
  describedById: string;
} & ComponentProps<typeof Button>) {
  if (!locked) {
    return (
      <Button className={className} {...props}>
        {children}
      </Button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1" title={reason}>
      <Button {...props} disabled aria-describedby={describedById} className={cn("gap-1.5", className)}>
        <Icon name="lock" size={16} />
        {children}
      </Button>
      <span id={describedById} className="text-meta text-muted-fg">
        {reason}
      </span>
    </span>
  );
}
