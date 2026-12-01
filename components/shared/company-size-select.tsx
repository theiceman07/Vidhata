"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { COMPANY_SIZES } from "@/lib/config/company-size";
import { cn } from "@/lib/utils";

/**
 * Company size as the project's own Select (Radix), dressed to match Input exactly: same height,
 * border, radius, text size and focus ring. The stored values are COMPANY_SIZES[].value
 * (lib/config/company-size.ts); the labels are display only. Used on /signup and in the
 * company-size prompt on /documents.
 */
export function CompanySizeSelect({
  id,
  value,
  onValueChange,
  invalid,
  describedBy,
  className,
}: {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange} required>
      <SelectTrigger
        id={id}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={cn(
          // Input's own classes; the defaults (h-10, text-meta, ring-2 offset-2) are overridden.
          "h-11 rounded-control border-line bg-paper px-3 py-2 text-base text-ink data-[placeholder]:text-muted-fg focus:border-accent focus:ring-1 focus:ring-accent focus:ring-offset-0 aria-[invalid=true]:border-blocked md:text-meta",
          className,
        )}
      >
        <SelectValue placeholder="Select company size" />
      </SelectTrigger>
      <SelectContent
        position="popper"
        side="bottom"
        align="start"
        sideOffset={4}
        avoidCollisions={false}
        className="w-[var(--radix-select-trigger-width)] min-w-0 shadow-card data-[side=bottom]:translate-y-0 [&_[data-radix-select-viewport]]:!h-auto"
      >
        {COMPANY_SIZES.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            className="rounded-control py-2 text-body focus:bg-accent/10 data-[state=checked]:bg-accent/10 data-[state=checked]:font-medium"
          >
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
