import type { DraftQuestionGroup, DraftRequest } from "@/lib/drafting";
import type { ModelledContractType } from "@/lib/types";

export type PartyType = "company" | "individual";

export interface PartyRoles {
  /** What the first party is called in this contract, e.g. "Buyer". */
  first: string;
  /** What the second party is called, e.g. "Supplier". */
  second: string;
}

/**
 * What each party is called on the draft form, by contract. The server's request fields are
 * disclosing_party / receiving_party for every contract; only the labels change here.
 */
export const PARTY_ROLES: Record<ModelledContractType | "other", PartyRoles> = {
  nda: { first: "Disclosing party", second: "Receiving party" },
  vendor: { first: "Buyer", second: "Supplier" },
  msa: { first: "Buyer", second: "Supplier" },
  employment: { first: "Employer", second: "Employee" },
  other: { first: "First party", second: "Second party" },
};

/**
 * Party labels by backend contract code, from Poornaa's form mapping (1 Dec 2026). Multi-party
 * contracts (Founders', SHA, Pre-SHA, Partnership) use an interim pair until the API takes a list.
 */
export const PARTY_ROLES_BY_CODE: Record<string, PartyRoles> = {
  nda: { first: "Disclosing party", second: "Receiving party" },
  vendor_supplier: { first: "Buyer", second: "Supplier" },
  msa: { first: "Buyer", second: "Supplier" },
  service_agreement: { first: "Buyer (client)", second: "Supplier (service provider)" },
  sales_agreement: { first: "Buyer", second: "Supplier (seller)" },
  sow: { first: "Buyer", second: "Supplier" },
  sla: { first: "Buyer", second: "Supplier" },
  consultant_freelancer: { first: "Client", second: "Consultant" },
  dpa: { first: "Controller", second: "Processor" },
  loi: { first: "Company", second: "Investor" },
  term_sheet_investment: { first: "Company", second: "Investor" },
  sha: { first: "Company", second: "Investor" },
  founders_agreement: { first: "Company", second: "The Founders" },
  pre_sha: { first: "Company", second: "The Founders" },
  partnership_deed: { first: "Partner 1", second: "Partner 2" },
  offer_letter: { first: "Employer", second: "Employee" },
  employment_contract: { first: "Employer", second: "Employee" },
  esop: { first: "Employer", second: "Employee (option holder)" },
  conf_ip_assignment: { first: "Company (assignee)", second: "Assignor" },
};

/** The labels for a document: by its backend code when known, else by its modelled type. */
export function partyRolesFor(code: string | undefined, type: ModelledContractType | "other"): PartyRoles {
  return (code && PARTY_ROLES_BY_CODE[code]) || PARTY_ROLES[type] || PARTY_ROLES.other;
}

/** NDAs only: the server reads `mutual` for an NDA and ignores it for every other contract. */
export function asksMutual(type: ModelledContractType | "other"): boolean {
  return type === "nda";
}

export interface PartyFields {
  name: string;
  type: PartyType;
  address: string;
}

export interface DraftForm {
  first: PartyFields;
  second: PartyFields;
  effective_date: string;
  term_months: string;
  seat: string;
  mutual: boolean;
}

export function emptyDraftForm(): DraftForm {
  const party = (): PartyFields => ({ name: "", type: "company", address: "" });
  return { first: party(), second: party(), effective_date: "", term_months: "12", seat: "", mutual: true };
}

/** True when the five required deal facts are there and in range. Addresses are optional. */
export function draftFormReady(f: DraftForm): boolean {
  const term = Number(f.term_months);
  return (
    f.first.name.trim() !== "" &&
    f.second.name.trim() !== "" &&
    /^\d{4}-\d{2}-\d{2}$/.test(f.effective_date) &&
    Number.isInteger(term) &&
    term >= 1 &&
    term <= 120 &&
    f.seat.trim() !== ""
  );
}

/** The slots the form itself asks (parties, addresses), so they are not asked twice under the questions. */
export const FORM_SLOTS = new Set(["party_a_type", "party_b_type", "party_a_address", "party_b_address"]);

/**
 * The /draft request from the form and the answers given so far. Blank answers are left out, so an
 * unanswered question stays open (the server keeps its marker). `mutual` is sent for an NDA only.
 * Always a preview: nothing is saved in this release.
 */
export function buildDraftRequest(
  f: DraftForm,
  type: ModelledContractType | "other",
  answers: Record<string, string>,
): DraftRequest {
  const terms: Record<string, string> = {};
  for (const [slot, value] of Object.entries(answers)) {
    if (!FORM_SLOTS.has(slot) && value.trim() !== "") terms[slot] = value.trim();
  }
  terms.party_a_type = f.first.type;
  terms.party_b_type = f.second.type;
  if (f.first.address.trim()) terms.party_a_address = f.first.address.trim();
  if (f.second.address.trim()) terms.party_b_address = f.second.address.trim();
  const request: DraftRequest = {
    disclosing_party: f.first.name.trim(),
    receiving_party: f.second.name.trim(),
    effective_date: f.effective_date,
    term_months: Number(f.term_months),
    seat: f.seat.trim(),
    terms,
    preview: true,
  };
  if (asksMutual(type)) request.mutual = f.mutual;
  return request;
}

/** The server's questions minus the ones the form already asks; empty topics are dropped. */
export function questionsToAsk(groups: readonly DraftQuestionGroup[]): DraftQuestionGroup[] {
  return groups
    .map((g) => ({ ...g, questions: g.questions.filter((q) => !FORM_SLOTS.has(q.slot)) }))
    .filter((g) => g.questions.length > 0);
}
