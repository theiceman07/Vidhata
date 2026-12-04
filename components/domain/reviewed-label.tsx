import * as React from "react";
import { Icon } from "@/components/shared/icon";
import type { SignOffRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Shown to a client only where an advocate's sign-off is on record. Without one it draws nothing. */
export function ReviewedByAdvocate({ signOff, className }: { signOff: SignOffRecord | null; className?: string }) {
  if (!signOff) return null;
  return (
    <span data-testid="reviewed-by-advocate" className={cn("inline-flex items-center gap-1 text-meta font-medium text-ink", className)}>
      <Icon name="check" size={16} className="text-done" />
      Reviewed by advocate
    </span>
  );
}
