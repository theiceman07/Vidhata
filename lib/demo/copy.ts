import { demoEnabled } from "@/lib/api/source";

/** The demo's fixed wording, in one place so no screen words it its own way. */
export const NOT_RECORDED = "not recorded yet";
export const NO_FINDINGS_RECORDED = "No findings recorded. This does not mean the document was checked.";
export const UNVERIFIED_RULE_LABEL = "Unverified rule";
export const TEST_DATA_NOTICE =
  "Synthetic test data. The documents and findings on these screens are test data, not a real review.";

/** What a screen says over an empty findings list: its own words, except in the demo. */
export function noFindingsText(otherwise: string): string {
  return demoEnabled() ? NO_FINDINGS_RECORDED : otherwise;
}
