import type { ModelledContractType } from "@/lib/types";

/**
 * The catalogue of agreement types: exactly nineteen, in the order the owner gave them (27 Nov 2026),
 * with the owner's names. There are no groups: the list is one list.
 *
 * One flag per type decides whether a draft can start: `available`. Flip it and the picker follows,
 * with no code change. An available type names the kind of document the drafter produces
 * (`draftType`) and what a drafted document is called (`draftLabel`). A type that is not available is
 * shown, disabled, as "Coming soon".
 *
 * `id` is the frontend's own key (picker, "tell us which one you need"). `backendCode` is the
 * backend's contract_types.code for the same agreement, or null where the backend has no code for it
 * yet. Only an available type is ever sent to the backend, through BACKEND_CODE_BY_TYPE in
 * lib/api/backend-documents.ts; `backendCode` here documents the match so a change on either side is
 * seen. It is checked in lib/mock/intake-options.mock.test.ts.
 */
interface ContractTypeBase {
  id: string;
  /** As the owner's list names it. */
  label: string;
  /** vidhata_be supabase/migrations/..._03_contract_types.sql `code`, or null when it has none. */
  backendCode: string | null;
  /** Kept off every list until the owner decides. Nothing is hidden today. */
  hidden?: boolean;
}

export type ContractTypeOption =
  | (ContractTypeBase & {
      available: true;
      draftType: ModelledContractType;
      draftLabel: string;
    })
  | (ContractTypeBase & { available: false });

export const CONTRACT_CATALOGUE: ContractTypeOption[] = [
  {
    id: "nda",
    label: "NDA",
    backendCode: "nda",
    available: true,
    draftType: "nda",
    draftLabel: "NDA",
  },
  // Codes for the 8 new launch types come from migration 25 (Poornaa, 29 Nov), not yet approved or
  // applied: they stay available: false ("Coming soon") until the migration is live and Tejaswi says so.
  { id: "sow", label: "SOW (Statement of Work)", backendCode: "sow", available: false },
  // MSA and Employment Agreement were hidden until the owner decided. They are listed now, as
  // coming soon: a draft of either still cannot be started from the picker or a brief.
  { id: "msa", label: "MSA (Master Services Agreement)", backendCode: "msa", available: false },
  { id: "sla", label: "SLA (Service Level Agreement)", backendCode: "sla", available: false },
  { id: "letter-of-intent", label: "Letter of Intent", backendCode: "loi", available: false },
  { id: "offer-letter", label: "Offer Letter", backendCode: "offer_letter", available: false },
  {
    id: "confidentiality-ip",
    label: "Confidentiality and IP Assignment",
    backendCode: "conf_ip_assignment",
    available: false,
  },
  { id: "employment", label: "Employment Agreement", backendCode: "employment_contract", available: false },
  {
    id: "vendor",
    label: "Vendor Agreement (MSME)",
    backendCode: "vendor_supplier",
    available: true,
    draftType: "vendor",
    draftLabel: "Vendor agreement",
  },
  { id: "service-agreement", label: "Service Agreement", backendCode: "service_agreement", available: false },
  { id: "sales-agreement", label: "Sales Agreement", backendCode: "sales_agreement", available: false },
  { id: "partnership", label: "Partnership Deed", backendCode: "partnership_deed", available: false },
  {
    id: "consultancy",
    label: "Consultancy Agreement",
    backendCode: "consultant_freelancer",
    available: false,
  },
  { id: "data-processing", label: "Data Processing Agreement", backendCode: "dpa", available: false },
  { id: "cofounder", label: "Founders' Agreement", backendCode: "founders_agreement", available: false },
  { id: "shareholders", label: "Shareholders' Agreement (SHA)", backendCode: "sha", available: false },
  {
    id: "term-sheet",
    label: "Term Sheet (Equity, CCPS, CCD)",
    backendCode: "term_sheet_investment",
    available: false,
  },
  { id: "pre-shareholder", label: "Pre-Shareholder Agreement", backendCode: "pre_sha", available: false },
  {
    id: "employment-esop",
    label: "Employment Agreement with ESOP",
    // Confirmed by Poornaa (29 Nov): this maps to the existing backend type `esop`.
    backendCode: "esop",
    available: false,
  },
];

/**
 * THE ONE FLAG for the types the backend has no code for (backendCode null). Those are not available,
 * and must not look it: "coming-soon" shows them labelled "Coming soon" everywhere a type is listed
 * (pricing, /contracts, the picker); "hidden" drops them from every list. Change this one line to switch.
 */
export const UNMAPPED_TYPES: "coming-soon" | "hidden" = "coming-soon";

/**
 * Codes added by migration 25 (Poornaa, 29 Nov), plus esop. Not yet live, so these types still
 * count as having no backend type: "Coming soon" everywhere, exactly as before the codes were known.
 * Remove a code from this set only once migration 25 is live and Tejaswi says so.
 */
export const PENDING_MIGRATION_CODES: ReadonlySet<string> = new Set([
  "sow", "service_agreement", "sales_agreement", "loi",
  "conf_ip_assignment", "dpa", "offer_letter", "pre_sha",
  // Existing backend type, but it cannot be drafted until Poornaa's drafting branch is pushed.
  "esop",
]);

/** The backend has no live type for this yet (no code, or a code still pending its migration). */
export function isUnmapped(entry: ContractTypeOption): boolean {
  return entry.backendCode === null || PENDING_MIGRATION_CODES.has(entry.backendCode);
}

/** Whether a type is shown at all, under the flag above and the entry's own `hidden`. */
export function isListed(entry: ContractTypeOption): boolean {
  return !entry.hidden && !(UNMAPPED_TYPES === "hidden" && isUnmapped(entry));
}

/** What a client is shown: the catalogue without any type held back. */
export const LISTED_CATALOGUE = CONTRACT_CATALOGUE.filter(isListed);

/**
 * Types a document can still carry although the picker no longer starts a draft of them: the
 * backend (and an older document) has them, so their label has to resolve. MSA and employment.
 */
const LEGACY_DRAFT_TYPES: { value: ModelledContractType; label: string }[] = [
  { value: "msa", label: "Master Services Agreement" },
  { value: "employment", label: "Employment agreement" },
];

/**
 * The types a draft can start from, under the names a drafted document carries. Derived from the
 * catalogue so the flag stays the only switch, plus the legacy labels above.
 */
export const CONTRACT_TYPES = [
  ...CONTRACT_CATALOGUE.flatMap((entry) =>
    entry.available ? [{ value: entry.draftType, label: entry.draftLabel }] : [],
  ),
  ...LEGACY_DRAFT_TYPES,
];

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
