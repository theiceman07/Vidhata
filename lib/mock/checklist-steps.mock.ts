import { CONTRACT_CATALOGUE } from "./intake-options.mock";
import type { ContractDocument } from "@/lib/types";

/**
 * MOCK execution steps, one short list per agreement type in the catalogue (all 19).
 *
 * These are placeholders to show how a per-type checklist reads. No advocate has checked them. They
 * state no stamp-duty amount, no fee, no time limit and no statute: no digits at all (a test holds
 * that). A real checklist comes from the advocate's sign-off and replaces these.
 */
export const MOCK_STEPS_LABEL = "Mock steps, not yet checked by an advocate";

const COMMON = [
  "Check that both parties' names and addresses are right in the settled document.",
  "Ask your advocate which stamping and registration steps apply, and follow what they confirm.",
  "Have each signatory sign where the signature block asks.",
  "Keep one signed copy for each party.",
];

const BY_TYPE: Record<string, string[]> = {
  nda: [
    "Check the effective date and who is disclosing and who is receiving.",
    "Check that each signatory is authorised to sign for their side.",
    ...COMMON.slice(1),
  ],
  sow: ["Check the deliverables and the schedule against what was agreed.", ...COMMON],
  msa: ["Check that the scope of services matches the work you expect to order.", ...COMMON],
  sla: ["Check the service levels against what the provider can actually deliver.", ...COMMON],
  "letter-of-intent": ["Check which parts are meant to bind and which are not.", ...COMMON],
  "offer-letter": ["Check the role, start date and pay against what was offered.", ...COMMON],
  "confidentiality-ip": ["Check that the work covered is described as agreed.", ...COMMON],
  employment: ["Check the role, pay and notice terms against the offer.", ...COMMON],
  vendor: ["Check the goods or services, price and payment terms against the order.", ...COMMON],
  "service-agreement": ["Check the services and fees against what was agreed.", ...COMMON],
  "sales-agreement": ["Check the goods, price and delivery terms against the order.", ...COMMON],
  partnership: ["Check each partner's contribution and share against what was agreed.", ...COMMON],
  consultancy: ["Check the scope of work and fees against the engagement.", ...COMMON],
  "data-processing": ["Check what data is handled, by whom, and for what purpose.", ...COMMON],
  cofounder: ["Check each founder's role and equity against what was agreed.", ...COMMON],
  shareholders: ["Check the shareholders and their holdings against the cap table.", ...COMMON],
  "term-sheet": ["Check the investment terms against what the investor proposed.", ...COMMON],
  "pre-shareholder": ["Check the parties and their intended holdings against what was agreed.", ...COMMON],
  "employment-esop": ["Check the pay and the option grant against the offer.", ...COMMON],
};

/** The catalogue id a document's type maps to. The four modelled types share their catalogue id. */
function catalogueId(type: ContractDocument["type"]): string | null {
  return type === "other" ? null : type;
}

/** The catalogue ids this mock covers: every type in the catalogue. */
export const MOCK_STEP_TYPES: string[] = CONTRACT_CATALOGUE.map((t) => t.id);

export interface MockStepList {
  typeId: string;
  typeLabel: string;
  steps: string[];
}

/** The mock steps for a document's type, or null where the type has none (an "other" document). */
export function mockStepsFor(type: ContractDocument["type"]): MockStepList | null {
  const id = catalogueId(type);
  const entry = id ? CONTRACT_CATALOGUE.find((t) => t.id === id) : undefined;
  const steps = id ? BY_TYPE[id] : undefined;
  if (!entry || !steps) return null;
  return { typeId: entry.id, typeLabel: entry.label, steps };
}

/** Every list, for the tests and a review of the wording. */
export function allMockStepLists(): MockStepList[] {
  return CONTRACT_CATALOGUE.flatMap((t) => {
    const steps = BY_TYPE[t.id];
    return steps ? [{ typeId: t.id, typeLabel: t.label, steps }] : [];
  });
}
