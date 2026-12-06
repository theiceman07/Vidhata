import { UNVERIFIED_RULE_LABEL } from "@/lib/demo/copy";
import { showUnverifiedRuleBadge } from "@/lib/demo/rules";

/** Demo only. A span, so it may sit inside a button. */
export function UnverifiedRuleBadge({ finding }: { finding: { source?: string; ruleVerified?: boolean } }) {
  if (!showUnverifiedRuleBadge(finding)) return null;
  return (
    <span
      data-testid="unverified-rule"
      className="inline-block rounded-full border border-dashed border-ink/60 bg-surface px-2 py-0.5 text-label font-medium text-ink"
    >
      {UNVERIFIED_RULE_LABEL}
    </span>
  );
}
