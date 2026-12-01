/** Where a client with no organisation is sent. */
export const ORG_ONBOARDING_PATH = "/onboarding/organisation";

/** The onboarding page itself is never checked or redirected: that is what keeps it from looping. */
export function isOrgOnboardingPath(pathname: string): boolean {
  return pathname === ORG_ONBOARDING_PATH || pathname.startsWith(`${ORG_ONBOARDING_PATH}/`);
}

export type OrgCheck = { status: "ok" } | { status: "no-org" } | { status: "error"; error: unknown };

/** What the client portal does once the role check has passed. */
export type OrgGateAction = "render" | "wait" | "redirect";

/**
 * "render": show the page. "wait": show the loader. "redirect": send to ORG_ONBOARDING_PATH.
 * check is null while getMe() has not answered. An error renders the page: a failed lookup must
 * not lock a client out.
 */
export function orgGateAction(pathname: string, check: OrgCheck | null): OrgGateAction {
  if (isOrgOnboardingPath(pathname)) return "render";
  if (!check) return "wait";
  if (check.status === "no-org") return "redirect";
  return "render";
}
