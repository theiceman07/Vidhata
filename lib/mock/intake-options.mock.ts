import type { ModelledContractType } from "@/lib/types";

/**
 * The catalogue of contract types, in the groups it is published in.
 *
 * One flag per type decides whether a draft can start: `available`. Flip it
 * and the picker follows, with no code change. An available type names the
 * kind of document the drafter produces (`draftType`) and what a drafted
 * document is called (`draftLabel`). A type that is not available is shown,
 * disabled, as "Coming soon".
 *
 * The names are the source list's own. Its group boundaries were read from
 * the order of the entries (4, 4, 4, 4, 3 under the five headings), not from
 * an explicit marker, so confirm them against the original document.
 */
export type ContractGroupId = "commercial" | "corporate" | "hr" | "financial";

export interface ContractGroup {
  id: ContractGroupId;
  label: string;
}

export const CONTRACT_GROUPS: ContractGroup[] = [
  { id: "commercial", label: "Commercial and sales" },
  { id: "corporate", label: "Corporate and confidentiality" },
  { id: "hr", label: "HR and employment" },
  { id: "financial", label: "Founders and investment" },
];

interface ContractTypeBase {
  id: string;
  /** The contract's name, as the backend's launch list gives it. */
  label: string;
  group: ContractGroupId;
  /** The backend's doc_type code (docs/drafting_agent_launch.md, "The 19 launch contract codes"). */
  code: string;
  /**
   * Kept off every list (the picker, the public contracts page, the brief reader) until the owner
   * decides. A hidden type stays in the data model so an existing document still shows its label.
   */
  hidden?: boolean;
}

/**
 * `available` is true only once the contract's preview has passed on a test document and the owner
 * has said go (Tejaswi, 1 Dec 2026). The public count (/contracts, /pricing) is read from it.
 * A type the screens model keeps its `draftType` and `draftLabel` either way, so an existing
 * document of that type keeps its name.
 */
export type ContractTypeOption =
  // A type the screens do not model has no draftType: it is created and read by its backend code.
  | (ContractTypeBase & { available: boolean; draftType?: ModelledContractType; draftLabel?: string });

/** The backend's 19 launch contracts (Tejaswi, 1 Dec 2026: the catalogue is the backend's list). */
export const CONTRACT_CATALOGUE: ContractTypeOption[] = [
  // Commercial and sales
  { id: "vendor", label: "Vendor and Supplier Agreement", group: "commercial", code: "vendor_supplier", available: true, draftType: "vendor", draftLabel: "Vendor agreement" },
  { id: "msa", label: "Master Services Agreement", group: "commercial", code: "msa", available: false, draftType: "msa", draftLabel: "Master Services Agreement" },
  { id: "sow", label: "Statement of Work", group: "commercial", code: "sow", available: false },
  { id: "sla", label: "Service Level Agreement", group: "commercial", code: "sla", available: false },
  { id: "service-agreement", label: "Service Agreement", group: "commercial", code: "service_agreement", available: false },
  { id: "sales-agreement", label: "Sales Agreement", group: "commercial", code: "sales_agreement", available: false },
  { id: "loi", label: "Letter of Intent", group: "commercial", code: "loi", available: false },

  // Corporate and confidentiality
  { id: "nda", label: "Non-Disclosure Agreement", group: "corporate", code: "nda", available: true, draftType: "nda", draftLabel: "NDA" },
  { id: "confidentiality-ip", label: "Confidentiality and IP Assignment Agreement", group: "corporate", code: "conf_ip_assignment", available: false },
  { id: "data-processing", label: "Data Processing Agreement", group: "corporate", code: "dpa", available: false },
  { id: "partnership", label: "Partnership Deed", group: "corporate", code: "partnership_deed", available: false },

  // HR and employment
  { id: "offer-letter", label: "Offer Letter", group: "hr", code: "offer_letter", available: false },
  { id: "employment", label: "Employment Agreement", group: "hr", code: "employment_contract", available: false, draftType: "employment", draftLabel: "Employment agreement" },
  { id: "consultant", label: "Consultancy Agreement", group: "hr", code: "consultant_freelancer", available: false },
  { id: "esop", label: "Employment Agreement with ESOP", group: "hr", code: "esop", available: false },

  // Founders and investment
  { id: "cofounder", label: "Founders' Agreement", group: "financial", code: "founders_agreement", available: false },
  { id: "shareholders", label: "Shareholders' Agreement", group: "financial", code: "sha", available: false },
  { id: "pre-sha", label: "Pre-Shareholders' Agreement", group: "financial", code: "pre_sha", available: false },
  { id: "term-sheet", label: "Term Sheet", group: "financial", code: "term_sheet_investment", available: false },
];

/** What a client is shown: the catalogue without any type held back. */
export const LISTED_CATALOGUE = CONTRACT_CATALOGUE.filter((entry) => !entry.hidden);

/** The types a draft can start from: available ones only. Derived from the flag, so it stays the only switch. */
export const DRAFTABLE_TYPES = CONTRACT_CATALOGUE.flatMap((entry) =>
  entry.available && entry.draftType && entry.draftLabel ? [{ value: entry.draftType, label: entry.draftLabel }] : [],
);

/**
 * The name a drafted document of each modelled type carries, whether or not new drafts of it can
 * start: an existing document keeps its label.
 */
export const CONTRACT_TYPES = CONTRACT_CATALOGUE.flatMap((entry) =>
  entry.draftType && entry.draftLabel ? [{ value: entry.draftType, label: entry.draftLabel }] : [],
);

export const INDIAN_STATES = [
  "Delhi",
  "Maharashtra",
  "Karnataka",
  "Tamil Nadu",
  "Telangana",
  "Gujarat",
  "West Bengal",
  "Haryana",
  "Uttar Pradesh",
  "Kerala",
] as const;
