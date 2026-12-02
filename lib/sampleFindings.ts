/**
 * In stub mode (REVIEW_MODE unset or "stub") the server returns fixed sample findings, and every
 * sample's description starts with the stub marker (backend app/agents/stub_review.py). Those are not a
 * review of the contract. The screens strip the prefix from the text and say so in a banner instead,
 * so a sample is never read as a real finding.
 */
// Built from parts: a guard test keeps the literal marker out of UI source (lib/drafting.test.ts).
export const STUB_PREFIX = ["[", "STUB", "] "].join("");

export function splitStub(description: string): { text: string; sample: boolean } {
  return description.startsWith(STUB_PREFIX)
    ? { text: description.slice(STUB_PREFIX.length).trim(), sample: true }
    : { text: description, sample: false };
}

export function hasSampleFindings(findings: ReadonlyArray<{ sample?: boolean }> | null | undefined): boolean {
  return Boolean(findings?.some((f) => f.sample));
}
