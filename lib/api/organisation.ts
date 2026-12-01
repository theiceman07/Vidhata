import { isCompanySize, type CompanySize } from "@/lib/config/company-size";
import { setMockOrg } from "./me";
import { MockApiError, randomDelay, shouldSimulateFailure } from "./delay";

/**
 * MOCK. Organisation setup for a client who signed in with Google and has no organisation yet
 * (role startup_user, org_id null). POST /documents needs an organisation, and the backend endpoint
 * that creates one (Manoj) does not exist yet.
 *
 * createOrganisation() below is a stand-in for that endpoint. It makes NO network call, writes
 * NOTHING to Supabase and NOTHING to user metadata (user metadata is client-writable and
 * unvalidated: the lead's review, 27 Nov 2026), and stores nothing but the mock account's "has an
 * organisation" flag for this tab (setMockOrg in me.ts, sessionStorage) so getMe() sees it. It waits like the other mock calls and can be made to fail with ?fail=1 in preview.
 *
 * To replace it: keep the signature, POST OrganisationInput to Manoj's endpoint (through lib/api,
 * never from a component), and return the organisation the backend answers with. The input keys
 * and COMPANY_SIZES values are what that endpoint would receive. SERVER-SIDE VALIDATION IS THE
 * BACKEND'S: organisationProblems() is a client-side convenience for showing a message beside the
 * field, and must never be trusted as the check.
 */

export const ORGANISATION_LIMITS = { name: 200, industry: 100, city: 100 } as const;

export interface OrganisationInput {
  name: string;
  companySize: CompanySize;
  /** Optional. */
  industry?: string;
  /** Optional. */
  city?: string;
}

/** What the endpoint is expected to answer with. The id here is a placeholder, not a real organisation id. */
export interface Organisation {
  id: string;
  name: string;
  companySize: CompanySize;
  industry: string | null;
  city: string | null;
}

export type OrganisationProblems = Partial<Record<"name" | "companySize" | "industry" | "city", string>>;

/**
 * What is wrong with the fields, by field. Client-side only (see above). Takes the raw form values,
 * so companySize is a string until it has passed.
 */
export function organisationProblems(input: {
  name: string;
  companySize: string;
  industry?: string;
  city?: string;
}): OrganisationProblems {
  const problems: OrganisationProblems = {};
  const name = input.name.trim();
  if (!name) problems.name = "Enter your organisation's name.";
  else if (name.length > ORGANISATION_LIMITS.name) {
    problems.name = `Use at most ${ORGANISATION_LIMITS.name} characters.`;
  }
  if (!isCompanySize(input.companySize)) problems.companySize = "Choose your company size.";
  if ((input.industry ?? "").trim().length > ORGANISATION_LIMITS.industry) {
    problems.industry = `Use at most ${ORGANISATION_LIMITS.industry} characters.`;
  }
  if ((input.city ?? "").trim().length > ORGANISATION_LIMITS.city) {
    problems.city = `Use at most ${ORGANISATION_LIMITS.city} characters.`;
  }
  return problems;
}

const blankToNull = (v: string | undefined) => v?.trim() || null;

/** MOCK of the backend's create-organisation endpoint. See the note at the top of this file. */
export async function createOrganisation(input: OrganisationInput): Promise<Organisation> {
  await randomDelay(600, 1000);
  if (shouldSimulateFailure()) {
    throw new MockApiError("We couldn't set up your organisation. Try again.");
  }
  // The real endpoint validates on the server; the mock refuses the same shapes so a caller is not
  // taught that a bad value works.
  if (Object.keys(organisationProblems(input)).length) {
    throw new MockApiError("Check the organisation details and try again.");
  }
  const organisation: Organisation = {
    id: `org-mock-${Math.random().toString(36).slice(2, 10)}`,
    name: input.name.trim(),
    companySize: input.companySize,
    industry: blankToNull(input.industry),
    city: blankToNull(input.city),
  };
  // The mock account now has an organisation, so the client portal's check (getMe) lets /documents open.
  setMockOrg(organisation.id);
  return organisation;
}
