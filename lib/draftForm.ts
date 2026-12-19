import type { DraftQuestionGroup, DraftRequest, ListedParty, PartyNotice } from "@/lib/drafting";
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

/** SOW only. The server does not ask this for a Statement of Work, but one clause depends on it. */
export const SUPPLIER_CATEGORIES = ["micro", "small", "medium", "not_msme"] as const;
export function asksSupplierCategory(code?: string): boolean {
  return code === "sow";
}

/**
 * Help text on the forms where late delivery or late work matters (Tejaswi, 16 Dec 2026). Word for
 * word as she wrote it: the wording is the advocate's, so it is not reworded here.
 */
export const TIME_OF_ESSENCE_HELP =
  "If work or goods arrive late and you still wish to proceed, accept them in writing and state at that moment that you reserve your right to claim compensation for the delay. If you do not give notice at acceptance, you lose your right to claim for that delay. Reserving your rights preserves your compensation claim, but it does not preserve a right to reject those goods or avoid the contract for that late delivery. If you want to reject or terminate instead, do not accept \u2014 and for goods, reject promptly before a reasonable time passes.";
export const TIME_OF_ESSENCE_CODES: readonly string[] = ["sow", "service_agreement", "vendor_supplier", "sla", "sales_agreement", "msa"];
/**
 * 016 slots the form asks itself (Poornaa, 17 Dec 2026). Service Agreement: `mobilisation_date`, a calendar
 * date, required, no default. Vendor: `payment_time_of_essence`, yes/no sent as true/false, default false (No).
 * Sales has the same yes/no slot, but the server asks it there, so these are per contract.
 */
export function asksMobilisationDate(code?: string): boolean {
  return code === "service_agreement";
}
export function asksPaymentTimeOfEssence(code?: string): boolean {
  return code === "vendor_supplier";
}
export function formSlotsFor(code?: string): Set<string> {
  const slots = new Set(FORM_SLOTS);
  if (asksMobilisationDate(code)) slots.add("mobilisation_date");
  if (asksPaymentTimeOfEssence(code)) slots.add("payment_time_of_essence");
  return slots;
}

export function timeOfEssenceHelp(code?: string): string | null {
  return code && TIME_OF_ESSENCE_CODES.includes(code) ? TIME_OF_ESSENCE_HELP : null;
}

/** A note above the parties for a contract whose version can name only so many. The partnership deed names two. */
export function partiesNote(code?: string): string | null {
  return code === "partnership_deed"
    ? "Two partners only. This version of the partnership deed names exactly two partners. A deed with more partners is not available yet."
    : null;
}

export interface PartyFields {
  name: string;
  type: PartyType;
  address: string;
  /** Where notices under the agreement are sent. */
  noticeAddress: string;
  noticeEmail: string;
  /** Optional. */
  noticeContact: string;
}

/** Every contract asks for notice details except the Offer Letter (Tejaswi, 17 Dec 2026). */
export function asksNotice(code?: string): boolean {
  return !!code && code in PARTY_ROLES_BY_CODE && code !== "offer_letter";
}

// ------------------------------------------------------------------ parties list (backend #74)

/** Founders', SHA and Pre-SHA name their parties as a list: a company, founders and investors. */
export const PARTIES_LIST_CODES = ["founders_agreement", "sha", "pre_sha"] as const;
export function usesPartiesList(code?: string): boolean {
  return !!code && (PARTIES_LIST_CODES as readonly string[]).includes(code);
}

export interface PartiesLimits {
  /** "required": the company must be named. "optional": it may be left out. */
  company: "required" | "optional";
  founders: { min: number; max: number };
  /** null: this contract has no investors. */
  investors: { min: number; max: number } | null;
}

export function partiesLimits(code?: string): PartiesLimits | null {
  if (code === "sha" || code === "pre_sha") {
    return { company: "required", founders: { min: 1, max: 4 }, investors: { min: 1, max: 3 } };
  }
  if (code === "founders_agreement") return { company: "optional", founders: { min: 2, max: 4 }, investors: null };
  return null;
}

/** One listed party on the form. The three notice fields are the same as on a two-party contract. */
export interface ListParty {
  name: string;
  description: string;
  noticeAddress: string;
  noticeEmail: string;
  noticeContact: string;
}

export interface PartiesForm {
  company: ListParty;
  founders: ListParty[];
  investors: ListParty[];
}

export const emptyListParty = (): ListParty => ({ name: "", description: "", noticeAddress: "", noticeEmail: "", noticeContact: "" });

export function emptyPartiesForm(code?: string): PartiesForm {
  const lim = partiesLimits(code);
  const rows = (n: number) => Array.from({ length: n }, emptyListParty);
  return { company: emptyListParty(), founders: rows(lim?.founders.min ?? 1), investors: rows(lim?.investors?.min ?? 0) };
}

/** A name the server accepts: at most 200 characters, no [ ] { } and no line break. */
export function isValidPartyName(v: string): boolean {
  const n = v.trim();
  return n !== "" && n.length <= 200 && !/[\[\]{}\r\n]/.test(n);
}

const listNoticeReady = (p: ListParty) => p.noticeAddress.trim() !== "" && isValidEmail(p.noticeEmail);
const listPartyReady = (p: ListParty) => isValidPartyName(p.name) && listNoticeReady(p);
const listPartyBlank = (p: ListParty) =>
  [p.name, p.description, p.noticeAddress, p.noticeEmail, p.noticeContact].every((x) => x.trim() === "");

/** True when the list meets the counts for this contract and every listed party is complete. */
export function partiesListReady(list: PartiesForm, code?: string): boolean {
  const lim = partiesLimits(code);
  if (!lim) return false;
  const companyReady = lim.company === "required" ? listPartyReady(list.company) : listPartyBlank(list.company) || listPartyReady(list.company);
  if (!companyReady) return false;
  const inRange = (n: number, r: { min: number; max: number }) => n >= r.min && n <= r.max;
  if (!inRange(list.founders.length, lim.founders) || !list.founders.every(listPartyReady)) return false;
  if (lim.investors && (!inRange(list.investors.length, lim.investors) || !list.investors.every(listPartyReady))) return false;
  return true;
}

function listedOf(p: ListParty, withDescription: boolean): ListedParty {
  const out: ListedParty = { name: p.name.trim(), notice: noticeOf({ noticeAddress: p.noticeAddress, noticeEmail: p.noticeEmail, noticeContact: p.noticeContact } as PartyFields) };
  if (withDescription && p.description.trim()) out.description = p.description.trim();
  return out;
}

/** The `parties` block: company (when named), founders, and investors where the contract has them. */
export function buildParties(list: PartiesForm, code?: string): NonNullable<DraftRequest["parties"]> {
  const lim = partiesLimits(code);
  const parties: NonNullable<DraftRequest["parties"]> = { founders: list.founders.map((p) => listedOf(p, false)) };
  if (list.company.name.trim()) parties.company = listedOf(list.company, true);
  if (lim?.investors) parties.investors = list.investors.map((p) => listedOf(p, true));
  return parties;
}

export const NOTICE_HELP = "Notices under this agreement will be sent to this address and email.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function isValidEmail(v: string): boolean {
  return EMAIL_RE.test(v.trim());
}

/** True when a party's notice address is given and the notice email is a valid email. */
export function noticeReady(p: PartyFields): boolean {
  return p.noticeAddress.trim() !== "" && isValidEmail(p.noticeEmail);
}

export function noticeOf(p: PartyFields): PartyNotice {
  const n: PartyNotice = { address: p.noticeAddress.trim(), email: p.noticeEmail.trim() };
  if (p.noticeContact.trim()) n.contact_person = p.noticeContact.trim();
  return n;
}

export interface DraftForm {
  first: PartyFields;
  second: PartyFields;
  effective_date: string;
  term_months: string;
  seat: string;
  mutual: boolean;
  /** Founders', SHA and Pre-SHA only: the parties list. */
  list: PartiesForm;
}

export function emptyDraftForm(): DraftForm {
  const party = (): PartyFields => ({ name: "", type: "company", address: "", noticeAddress: "", noticeEmail: "", noticeContact: "" });
  return { first: party(), second: party(), effective_date: "", term_months: "12", seat: "", mutual: true, list: emptyPartiesForm() };
}

/** True when the five required deal facts are there and in range. Addresses are optional. */
export function draftFormReady(f: DraftForm, code?: string, answers: Record<string, string> = {}): boolean {
  const term = Number(f.term_months);
  const listed = usesPartiesList(code);
  if (listed && !partiesListReady(f.list, code)) return false;
  if (!listed && asksNotice(code) && !(noticeReady(f.first) && noticeReady(f.second))) return false;
  if (asksMobilisationDate(code) && !/^\d{4}-\d{2}-\d{2}$/.test(answers.mobilisation_date ?? "")) return false;
  return (
    (listed || (f.first.name.trim() !== "" && f.second.name.trim() !== "")) &&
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
  code?: string,
): DraftRequest {
  const terms: Record<string, string> = {};
  const own = formSlotsFor(code);
  for (const [slot, value] of Object.entries(answers)) {
    if (!own.has(slot) && value.trim() !== "") terms[slot] = value.trim();
  }
  if (asksMobilisationDate(code) && answers.mobilisation_date?.trim()) terms.mobilisation_date = answers.mobilisation_date.trim();
  if (asksPaymentTimeOfEssence(code)) terms.payment_time_of_essence = answers.payment_time_of_essence === "true" ? "true" : "false";
  if (!usesPartiesList(code)) {
    terms.party_a_type = f.first.type;
    terms.party_b_type = f.second.type;
    if (f.first.address.trim()) terms.party_a_address = f.first.address.trim();
    if (f.second.address.trim()) terms.party_b_address = f.second.address.trim();
  }
  const listed = usesPartiesList(code);
  const request: DraftRequest = {
    ...(listed ? { parties: buildParties(f.list, code) } : { disclosing_party: f.first.name.trim(), receiving_party: f.second.name.trim() }),
    effective_date: f.effective_date,
    term_months: Number(f.term_months),
    seat: f.seat.trim(),
    terms,
    preview: true,
  };
  if (asksMutual(type)) request.mutual = f.mutual;
  if (asksNotice(code) && !usesPartiesList(code)) {
    request.disclosing_party_notice = noticeOf(f.first);
    request.receiving_party_notice = noticeOf(f.second);
  }
  return request;
}

/** The server's questions minus the ones the form already asks; empty topics are dropped. */
export function questionsToAsk(groups: readonly DraftQuestionGroup[], code?: string): DraftQuestionGroup[] {
  const own = formSlotsFor(code);
  return groups
    .map((g) => ({ ...g, questions: g.questions.filter((q) => !own.has(q.slot)) }))
    .filter((g) => g.questions.length > 0);
}

// ------------------------------------------------------------------ wizard prefill

const PREFILL_KEY = (docId: string) => `vidhataa.draftPrefill.${docId}`;

export interface DraftPrefill {
  firstName?: string;
  secondName?: string;
  termMonths?: number;
  /** The wizard's State of execution, used to suggest the city. */
  state?: string;
  /** From the brief only when it states them clearly. */
  effectiveDate?: string;
  mutual?: boolean;
}

/**
 * The city suggested for each State the wizard offers, so the State and the city start out the same.
 * Only a suggestion: the client can change the city.
 */
export const STATE_CITY: Record<string, string> = {
  Delhi: "New Delhi",
  Maharashtra: "Mumbai",
  Karnataka: "Bengaluru",
  "Tamil Nadu": "Chennai",
  Telangana: "Hyderabad",
  Gujarat: "Ahmedabad",
  "West Bengal": "Kolkata",
  Haryana: "Gurugram",
  "Uttar Pradesh": "Lucknow",
  Kerala: "Thiruvananthapuram",
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/**
 * What a brief says clearly about mutual and the start date. Anything unclear is left out:
 * both "one-way" and "mutual" in one brief, or more than one date, gives nothing for that field.
 */
export function briefHints(brief: string): { mutual?: boolean; effectiveDate?: string } {
  const t = brief.toLowerCase();
  const out: { mutual?: boolean; effectiveDate?: string } = {};
  const oneWay = /\bone[- ]way\b|\bunilateral\b/.test(t);
  const mutual = /\bmutual\b|\bbilateral\b|\btwo[- ]way\b/.test(t);
  if (oneWay !== mutual) out.mutual = mutual;
  const dates = [...t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/g)];
  if (dates.length === 1) {
    const [, d, m, y] = dates[0];
    const day = Number(d);
    if (day >= 1 && day <= 31) out.effectiveDate = `${y}-${String(MONTHS.indexOf(m) + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return out;
}

/**
 * The wizard's facts, kept in this browser tab for the new document's draft form. The backend does
 * not store them yet, so without this the form would open empty. Never sent anywhere.
 */
export function saveDraftPrefill(docId: string, p: DraftPrefill): void {
  try {
    window.sessionStorage.setItem(PREFILL_KEY(docId), JSON.stringify(p));
  } catch {
    /* storage unavailable: the form opens empty, as before */
  }
}

export function draftFormWithPrefill(docId: string): DraftForm {
  const form = emptyDraftForm();
  let p: DraftPrefill | null = null;
  try {
    const raw = window.sessionStorage.getItem(PREFILL_KEY(docId));
    p = raw ? (JSON.parse(raw) as DraftPrefill) : null;
  } catch {
    p = null;
  }
  if (!p) return form;
  if (typeof p.firstName === "string") form.first.name = p.firstName.trim();
  if (typeof p.secondName === "string") form.second.name = p.secondName.trim();
  if (typeof p.termMonths === "number" && p.termMonths >= 1 && p.termMonths <= 120) form.term_months = String(p.termMonths);
  if (typeof p.state === "string" && STATE_CITY[p.state]) form.seat = STATE_CITY[p.state];
  if (typeof p.effectiveDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.effectiveDate)) form.effective_date = p.effectiveDate;
  if (typeof p.mutual === "boolean") form.mutual = p.mutual;
  return form;
}

// ------------------------------------------------------------------ answer labels

const CHOICE_LABELS: Record<string, string> = {
  aadhaar_esign: "Aadhaar e-sign",
  not_msme: "Not an MSME",
  msa_with_po: "MSA with purchase orders",
  buyer_owns: "Buyer owns",
  ad_hoc: "Ad hoc",
};

/** A server value as words: true/false as Yes/No, a code like "buyer_owns" as "Buyer owns". */
export function answerLabel(value: string): string {
  const v = value.trim();
  if (/^(true|yes)$/i.test(v)) return "Yes";
  if (/^(false|no)$/i.test(v)) return "No";
  if (CHOICE_LABELS[v]) return CHOICE_LABELS[v];
  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(v)) {
    const words = v.replace(/_/g, " ");
    return words[0].toUpperCase() + words.slice(1);
  }
  return v;
}
