"use client";

import { cn } from "@/lib/utils";
import type { WorkspaceFinding } from "@/lib/types";
import { AddedByLabel } from "./added-by-label";
import { FindingRule } from "./finding-rule";
import { useFindingStateOf, useReviewScope } from "./review-scope-context";
import { ScopeTagLabel } from "./scope-tag-label";
import { SeverityMark } from "./severity";
import { StateLabel } from "./state-label";
import { UnverifiedLabel } from "./unverified-label";
import { showsUnverifiedLabel } from "@/lib/reviewState";

/**
 * A finding as it appears in the margin of its clause.
 *
 * Annotation, not cards: no border, no shadow, no surrounding box. A rule
 * in the severity colour, then the facts a reviewer triages on (number,
 * severity, state), then the concern.
 *
 * Hovering it lights the passage it concerns, so the link between the
 * words and the note is visible before anything is clicked.
 *
 * A settled finding collapses to a single line but is never removed.
 */
export function FindingBar({
  finding,
  number,
  selected,
  onSelect,
  onHover,
}: {
  finding: WorkspaceFinding;
  /** Display ordinal, "04". Never the opaque id. */
  number: string;
  selected: boolean;
  onSelect: () => void;
  onHover?: (hovering: boolean) => void;
}) {
  const state = useFindingStateOf()(finding);
  const settled = state === "settled";
  const tag = useReviewScope()?.tags[finding.findingId];

  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      onFocus={() => onHover?.(true)}
      onBlur={() => onHover?.(false)}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "relative block w-full rounded-r-control py-2.5 pl-4 pr-3 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        selected ? "bg-parchment" : "hover:bg-parchment/60",
      )}
    >
      <FindingRule finding={finding} className={selected ? "w-1" : undefined} />

      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-label text-muted-fg">Finding {number}</span>
        {!settled && <SeverityMark severity={finding.severity} />}
        <StateLabel state={state} />
        {finding.source === "advocate" && <AddedByLabel />}
        {showsUnverifiedLabel(finding) && <UnverifiedLabel />}
        {tag && <ScopeTagLabel tag={tag} />}
      </span>

      <span
        className={cn(
          "mt-1 block text-meta",
          settled ? "truncate text-muted-fg" : "line-clamp-3 text-ink",
        )}
      >
        {finding.description}
      </span>
    </button>
  );
}
