/**
 * MOCK. Raw replies in the six-layer shape the backend's review-summary route is documented to return,
 * before the adapter reads them. Nothing calls that route: these are stand-ins for the cases the panel
 * must draw truthfully, typed as the wire shape and never read by a screen without adaptReviewSummary.
 */
import type { ReviewSummaryWire } from "@/lib/reviewSummary";

type Layers = NonNullable<ReviewSummaryWire["layers"]>;

const INTAKE = { key: "R2_intake", ran: true, status: "completed" } satisfies Layers[number];
const CONSISTENCY = { key: "R6_consistency", ran: true, status: "completed", findings: 1 } satisfies Layers[number];
const ASYMMETRY = { key: "R7_asymmetry", ran: true, status: "completed", findings: 1 } satisfies Layers[number];
/** The backend's own word for a full read. Neutral until its terminal status is confirmed (ASSESSED_IS_TERMINAL). */
const ASYMMETRY_ASSESSED = { key: "R7_asymmetry", ran: true, status: "assessed", findings: 1 } satisfies Layers[number];
const GATE_LAYER = { key: "R8_citation_gate", ran: true, status: "completed" } satisfies Layers[number];
const TRIAGE_LAYER = { key: "R9_triage", ran: true, status: "completed" } satisfies Layers[number];
const RULES_VERIFIED = {
  key: "R3_R4_R5_rules",
  ran: true,
  status: "completed",
  findings: 2,
  review_status: "complete",
  completeness_status: "checked",
} satisfies Layers[number];

/** Live review: all six layers completed, rules verified (review_status complete), completeness checked, citations against the statute database. */
export const SUMMARY_LIVE_VERIFIED: ReviewSummaryWire = {
  reviewed: true,
  mode: "strict",
  layers: [INTAKE, RULES_VERIFIED, CONSISTENCY, ASYMMETRY, GATE_LAYER, TRIAGE_LAYER],
  gate: { screened: 5, passed: 4, blocked: 1, corpus: "database" },
  triage: { tier: "standard", score: 2.5, provisional: false },
};

/** What production sends today: a stub citation corpus and no rule verified, so the rules layer concluded nothing. */
export const SUMMARY_STUB_CORPUS: ReviewSummaryWire = {
  reviewed: true,
  mode: "strict",
  layers: [
    INTAKE,
    {
      key: "R3_R4_R5_rules",
      ran: true,
      status: "not_assessed",
      findings: 0,
      review_status: "no_rules_verified",
      completeness_status: "skipped_unverified_in_strict_mode",
    },
    CONSISTENCY,
    { key: "R7_asymmetry", ran: true, status: "partial", findings: 0 },
    GATE_LAYER,
    TRIAGE_LAYER,
  ],
  gate: { screened: 4, passed: 3, blocked: 1, corpus: "stub" },
  triage: { tier: "enhanced", score: 4.75, provisional: true },
};

/** Advocate-review mode: some rules unverified, findings recorded on them, asymmetry layer "assessed" (neutral). For an advocate to confirm or dismiss. */
export const SUMMARY_RULES_UNVERIFIED: ReviewSummaryWire = {
  reviewed: true,
  mode: "advocate_review",
  layers: [
    INTAKE,
    {
      key: "R3_R4_R5_rules",
      ran: true,
      status: "partial",
      findings: 3,
      review_status: "partial_unverified_rules",
      completeness_status: "skipped_unverified_in_strict_mode",
    },
    CONSISTENCY,
    ASYMMETRY_ASSESSED,
    GATE_LAYER,
    TRIAGE_LAYER,
  ],
  gate: { screened: 6, passed: 5, blocked: 1, corpus: "database" },
  triage: { tier: "enhanced", score: 4.25, provisional: true },
};

/** Rules verified, but the contract type has no required-clause list, so completeness was skipped. */
export const SUMMARY_COMPLETENESS_SKIPPED: ReviewSummaryWire = {
  ...SUMMARY_LIVE_VERIFIED,
  layers: [
    INTAKE,
    { ...RULES_VERIFIED, findings: 1, completeness_status: "no_required_clause_list" },
    CONSISTENCY,
    ASYMMETRY,
    GATE_LAYER,
    TRIAGE_LAYER,
  ],
};

/** A layer failed and the layers after it never started: no gate counts, no triage. */
export const SUMMARY_FAILED: ReviewSummaryWire = {
  reviewed: true,
  mode: "strict",
  layers: [INTAKE, RULES_VERIFIED, { key: "R6_consistency", ran: true, status: "failed" }],
};

export const SUMMARY_CASES = [
  { id: "live-verified", raw: SUMMARY_LIVE_VERIFIED },
  { id: "stub-corpus", raw: SUMMARY_STUB_CORPUS },
  { id: "rules-unverified", raw: SUMMARY_RULES_UNVERIFIED },
  { id: "completeness-skipped", raw: SUMMARY_COMPLETENESS_SKIPPED },
  { id: "failed", raw: SUMMARY_FAILED },
] as const;

/**
 * The ?layers= values the review page accepts in mock mode, so every case can be opened on any
 * mock document. Mock mode only: nothing reads this with the real backend on.
 */
export const SUMMARY_VARIANTS = {
  live: SUMMARY_LIVE_VERIFIED,
  stub: SUMMARY_STUB_CORPUS,
  unverified: SUMMARY_RULES_UNVERIFIED,
  unchecked: SUMMARY_COMPLETENESS_SKIPPED,
  failed: SUMMARY_FAILED,
} as const satisfies Record<string, ReviewSummaryWire>;

export type SummaryVariant = keyof typeof SUMMARY_VARIANTS;

/** The variant a ?layers= value names, or null for anything else (absent, empty, unknown). */
export function parseSummaryVariant(value: string | null | undefined): SummaryVariant | null {
  return value !== null && value !== undefined && Object.hasOwn(SUMMARY_VARIANTS, value)
    ? (value as SummaryVariant)
    : null;
}

/** What the mock "recorded" per document. A document with no entry has no record, and the screen says so. */
export const MOCK_REVIEW_SUMMARIES: Record<string, ReviewSummaryWire> = {
  "doc-msa-pending": SUMMARY_STUB_CORPUS,
  "doc-vendor-revision": SUMMARY_COMPLETENESS_SKIPPED,
  "doc-employment-rereview": SUMMARY_LIVE_VERIFIED,
};
