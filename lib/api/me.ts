import { randomDelay, shouldSimulateFailure, MockApiError } from "./delay";

/**
 * MOCK. Stand-in for the backend's GET /me (Manoj), which will answer { role, org_id }. The token
 * hook does NOT change: the token keeps its claims, and this endpoint is where the client learns
 * whether the account has an organisation.
 *
 * It makes NO network call. The shape matches GET /me so it can be swapped later: keep the
 * signature, GET /me through lib/api (never from a component), and map org_id to orgId.
 *
 * The mock account HAS an organisation by default, so normal local use is unchanged. To test the
 * no-organisation path, open any client page with ?mockOrg=none (and ?mockOrg=has to undo it). The
 * choice is held in sessionStorage for the tab, so it survives the redirect that drops the query.
 * The parameter is read only outside a production build. createOrganisation() calls
 * setMockOrg() on success, so the organisation it "created" counts as set.
 */

export type MeRole = "startup_user" | "advocate" | "admin";

/** What GET /me is expected to answer with, camel-cased. orgId is null for an account with no organisation. */
export interface Me {
  role: MeRole;
  orgId: string | null;
}

export const MOCK_ORG_KEY = "vidhata-mock-org";
const DEFAULT_MOCK_ORG_ID = "org-mock-default";

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Marks the mock account as having an organisation (id given) or none (null). Mock-only, tab-scoped. */
export function setMockOrg(orgId: string | null): void {
  try {
    storage()?.setItem(MOCK_ORG_KEY, orgId ?? "none");
  } catch {
    // sessionStorage unavailable: the mock account keeps its default for this load
  }
}

function toggleFromAddress(): void {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return;
  const wanted = new URLSearchParams(window.location.search).get("mockOrg");
  if (wanted === "none") setMockOrg(null);
  else if (wanted === "has") setMockOrg(DEFAULT_MOCK_ORG_ID);
}

function mockOrgId(): string | null {
  toggleFromAddress();
  let stored: string | null = null;
  try {
    stored = storage()?.getItem(MOCK_ORG_KEY) ?? null;
  } catch {
    stored = null;
  }
  if (stored === "none") return null;
  return stored ?? DEFAULT_MOCK_ORG_ID;
}

/** MOCK of GET /me. See the note at the top of this file. Rejects when the preview's ?fail=1 switch is on. */
export async function getMe(): Promise<Me> {
  await randomDelay(200, 400);
  if (shouldSimulateFailure()) throw new MockApiError("We couldn't check your account. Try again.");
  return { role: "startup_user", orgId: mockOrgId() };
}
