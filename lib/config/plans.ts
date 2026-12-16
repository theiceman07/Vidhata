import type { ModelledContractType, PlanId } from "@/lib/types";
import { rupees } from "./pricing";

/**
 * The plans (owner's call, 25 Nov 2026). They replace the three review tiers screening used to
 * assign: the client picks a plan at intake, each plan is priced per contract and covers a set of
 * agreement types, and the plan decides whether an advocate reviews the document. Every price the
 * product states for a document lives here.
 *
 * Turnaround and GST are to be confirmed by the owner. Until a value is set here, no page states
 * one.
 */
export interface Plan {
  id: PlanId;
  label: string;
  /** Rupees. 0 is free. */
  amount: number;
  /** What the amount is per. */
  per: string;
  /** The price as shown, derived so the two cannot disagree. */
  price: string;
  /** What the plan includes, as the owner wrote it. */
  includes: string[];
  /** A plan's own two lines, where it has them (Freemium). Shown on its card in place of the ticks. */
  summary?: string;
  warning?: string;
  /** Whether an advocate reviews and signs off. Freemium does not. */
  advocateReview: boolean;
  agreements: string[];
  /** Days, once the owner confirms them. null: not shown. */
  turnaround: string | null;
}

function plan(p: Omit<Plan, "price">): Plan {
  return { ...p, price: p.amount === 0 ? "₹0" : rupees(p.amount) };
}

export const PLANS: Plan[] = [
  plan({
    id: "freemium",
    label: "Freemium",
    amount: 0,
    per: "per month, 1 contract",
    summary: "One contract a month. You get the AI draft and every finding the screen raises, immediately.",
    warning:
      "No advocate reviews or signs off a Freemium draft. It is a starting point to negotiate from, not a document to sign.",
    includes: ["AI drafting", "Basic review"],
    advocateReview: false,
    agreements: ["NDA", "Letter of Intent", "Offer Letter", "Consultancy Agreement", "Basic Service Agreement"],
    turnaround: null,
  }),
  plan({
    id: "standard",
    label: "Standard",
    amount: 2499,
    per: "per contract",
    includes: ["AI drafting", "Indian-law checks", "Advocate review"],
    advocateReview: true,
    agreements: [
      "NDA",
      "SOW",
      "Offer Letter",
      "Confidentiality & IP Assignment",
      "Consultancy Agreement",
      "Vendor Agreement (MSME)",
      "Service Agreement",
    ],
    turnaround: null,
  }),
  plan({
    id: "business",
    label: "Business",
    amount: 4000,
    per: "per contract",
    includes: ["Advanced customisation", "Indian-law checks", "Advocate review"],
    advocateReview: true,
    agreements: [
      "MSA",
      "SLA",
      "Employment Agreement",
      "Sales Agreement",
      "Partnership Deed",
      "Data Processing Agreement",
      "Employment Agreement with ESOP",
    ],
    turnaround: null,
  }),
  plan({
    id: "premium",
    label: "Premium",
    amount: 6000,
    per: "per contract",
    includes: ["Complex drafting", "Detailed legal analysis", "Advocate review"],
    advocateReview: true,
    agreements: [
      "Founders' Agreement",
      "Shareholders' Agreement",
      "Term Sheet (Equity, CCPS, CCD)",
      "Pre-Shareholder Agreement",
    ],
    turnaround: null,
  }),
];

/** The lowest price of a plan with an advocate's review, for "from ₹…" lines. */
export function reviewedFrom(): Plan {
  return PLANS.filter((p) => p.advocateReview).reduce((a, b) => (b.amount < a.amount ? b : a));
}

export const PLAN_BY_ID: Record<PlanId, Plan> = Object.fromEntries(PLANS.map((p) => [p.id, p])) as Record<PlanId, Plan>;

export function planLabel(plan: PlanId | null | undefined): string {
  return plan ? PLAN_BY_ID[plan].label : "No plan";
}

/**
 * Which plans cover each agreement type the portal can draft, cheapest first. Read from the plans'
 * own agreement lists (an NDA is in Freemium and Standard; a vendor agreement with an MSME in
 * Standard; an MSA and an employment agreement in Business), so the two cannot drift.
 */
export const PLAN_AGREEMENT: Record<string, string[]> = {
  nda: ["NDA"],
  vendor_supplier: ["Vendor Agreement (MSME)"],
  msa: ["MSA"],
  employment_contract: ["Employment Agreement"],
  loi: ["Letter of Intent"],
  offer_letter: ["Offer Letter"],
  consultant_freelancer: ["Consultancy Agreement"],
  service_agreement: ["Basic Service Agreement", "Service Agreement"],
  sow: ["SOW"],
  conf_ip_assignment: ["Confidentiality & IP Assignment"],
  sla: ["SLA"],
  sales_agreement: ["Sales Agreement"],
  partnership_deed: ["Partnership Deed"],
  dpa: ["Data Processing Agreement"],
  esop: ["Employment Agreement with ESOP"],
  founders_agreement: ["Founders' Agreement"],
  sha: ["Shareholders' Agreement"],
  term_sheet_investment: ["Term Sheet (Equity, CCPS, CCD)"],
  pre_sha: ["Pre-Shareholder Agreement"],
};

const CODE_BY_TYPE: Record<ModelledContractType, string> = {
  nda: "nda",
  vendor: "vendor_supplier",
  msa: "msa",
  employment: "employment_contract",
};

/** A modelled type is read by its own code; any other type needs its backend code. */
export function plansFor(type: ModelledContractType | "other", code?: string): Plan[] {
  const key = type === "other" ? code : CODE_BY_TYPE[type];
  const names = (key && PLAN_AGREEMENT[key]) || [];
  return PLANS.filter((p) => p.agreements.some((a) => names.includes(a)));
}

/**
 * The plan chosen for the client when they have not chosen one, so the invite-only launch never
 * stops a client on a plan question. A type with one plan has it. A Service Agreement is covered by
 * Freemium (the basic one) and Standard; it defaults to Standard, the plan with an advocate's
 * review, which is what the portal settles. Any other type with several plans has no default: the
 * client chooses, as before.
 */
export function defaultPlanFor(type: ModelledContractType | "other", code?: string): PlanId | undefined {
  const covering = plansFor(type, code);
  if (covering.length === 1) return covering[0].id;
  if (type === "other" && code === "service_agreement" && covering.some((p) => p.id === "standard")) return "standard";
  return undefined;
}

export function planCovers(plan: PlanId, type: ModelledContractType | "other", code?: string): boolean {
  return plansFor(type, code).some((p) => p.id === plan);
}

/** Freemium: one contract per organisation per calendar month. */
export const FREEMIUM_MONTHLY_LIMIT = 1;

/** The queue offers the dearest plans first. Freemium never reaches the queue. */
export const PLAN_QUEUE_PRIORITY: Record<PlanId, number> = {
  premium: 0,
  business: 1,
  standard: 2,
  freemium: 3,
};

/**
 * The notice on every Freemium AI draft (Tejaswi, 25 Nov 2026): a persistent banner on the page, and
 * the same line on any export of the file once downloads exist. "Not reviewed." leads it in bold.
 */
export const AI_DRAFT_NOTICE_BODY =
  "This draft was produced by AI and screened against Indian statute. No advocate has reviewed its findings or signed it off. Upgrade to Standard to have an advocate settle every finding and sign.";
