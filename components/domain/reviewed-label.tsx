import * as React from "react";
import { Icon } from "@/components/shared/icon";
import type { SignOffRecord } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Shown to a client only where a real sign-off record exists (the advocate's name, enrolment number and time are checked on the record, never printed). */
export function ReviewedByAdvocate({ signOff, className }: { signOff: SignOffRecord | null; className?: string }) {
  // All three or nothing: the advocate's name, enrolment number and sign-off time.
  if (!signOff?.advocate.trim() || !signOff.enrolment.trim() || !signOff.at.trim()) return null;
  return (
    <span data-testid="reviewed-by-advocate" className={cn("inline-flex items-center gap-1 text-meta font-medium text-ink", className)}>
      <Icon name="check" size={16} className="text-done" />
      Vetted by a legal expert
    </span>
  );
}
