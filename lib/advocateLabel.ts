/**
 * The advocate is never named on any output. Every client screen says "a legal expert" and, where
 * a sign-off is recorded, the sign-off date. The name and enrolment number stay on the record and
 * in the server's audit trail only.
 */
export const ADVOCATE_ROLE = "a legal expert";
export const ADVOCATE_ROLE_CAPITAL = "A legal expert";

/** The role label for any advocate. The name is accepted so callers need not change, and ignored. */
export function advocateLabel(_name?: string): string {
  return ADVOCATE_ROLE;
}
