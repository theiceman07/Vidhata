import { demoEnabled } from "@/lib/api/source";

/**
 * Whether a finding is marked "Unverified rule" in the demo. A rule counts as verified only when
 * that is recorded; the backend records it on no finding today, so silence means unverified. A
 * finding the advocate added has no rule behind it and is left unmarked.
 */
export function showUnverifiedRuleBadge(finding: { source?: string; ruleVerified?: boolean }): boolean {
  return demoEnabled() && finding.source !== "advocate" && finding.ruleVerified !== true;
}
