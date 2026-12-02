/**
 * MOCK. Raw replies shaped like GET /documents/{id}/review-summary, before the adapter reads them.
 * The route does not exist yet, so each one is a stand-in for a case the panel must draw truthfully.
 * They are typed as the wire shape and are never read by a screen without adaptReviewSummary.
 */
import type { ReviewSummaryWire } from "@/lib/reviewSummary";

const LAYER_ROWS = [
  { layer: "INTAKE", status: "ran", findings: 0, ms: 410 },
  { layer: "COMPLETENESS", status: "ran", findings: 1, ms: 120 },
  { layer: "STATUTORY", status: "ran", findings: 2, ms: 980 },
  { layer: "CONSISTENCY", status: "ran", findings: 1, ms: 640 },
  { layer: "RISK_ASYMMETRY", status: "ran", findings: 1, ms: 530 },
  { layer: "CITATION_GATE", status: "ran", findings: 0, ms: 310 },
  { layer: "TRIAGE", status: "ran", findings: 0, ms: 15 },
] satisfies NonNullable<ReviewSummaryWire["layers"]>;

/**
 * A live review, every layer ran, completeness checked. It carries no advocate-verified field, so the
 * rules read as unverified and the unverified notice shows. No fixture here sets that field to true:
 * the clean state is not reachable from mock mode.
 */
export const SUMMARY_LIVE_COMPLETE: ReviewSummaryWire = {
  document_id: "doc-live-complete",
  draft_version: 2,
  mode: "live",
  layers: LAYER_ROWS,
  gate_counts: { passed: 4, blocked: 1, total: 5 },
  triage: { high: 1, medium: 2, low: 2 },
  completeness_status: "checked",
};

/** Server stub output: fixed samples. Must be labelled as sample whatever else it says. */
export const SUMMARY_STUB: ReviewSummaryWire = {
  ...SUMMARY_LIVE_COMPLETE,
  document_id: "doc-sample-output",
  mode: "stub",
  completeness_status: "not_checked",
};

/** Live, advocate verification explicitly false, and the statutory layer did not complete. */
export const SUMMARY_RULES_UNVERIFIED: ReviewSummaryWire = {
  ...SUMMARY_LIVE_COMPLETE,
  document_id: "doc-rules-unverified",
  advocate_verified: false,
  layers: LAYER_ROWS.map((l) =>
    l.layer === "STATUTORY"
      ? { layer: l.layer, status: "skipped", reason: "The statutory rules could not be confirmed current." }
      : l,
  ),
};

/** Live, but the completeness layer was skipped. Zero findings from it must not read as "complete". */
export const SUMMARY_COMPLETENESS_NOT_CHECKED: ReviewSummaryWire = {
  ...SUMMARY_LIVE_COMPLETE,
  document_id: "doc-completeness-not-checked",
  layers: LAYER_ROWS.map((l) =>
    l.layer === "COMPLETENESS"
      ? { layer: l.layer, status: "skipped", reason: "The contract type has no completeness checklist." }
      : l,
  ),
  completeness_status: "not_checked",
};

/** A layer failed, the layers after it never started, and no counts were recorded. */
export const SUMMARY_FAILED_PARTIAL: ReviewSummaryWire = {
  document_id: "doc-failed-partial",
  draft_version: 1,
  mode: "live",
  layers: [
    LAYER_ROWS[0],
    LAYER_ROWS[1],
    LAYER_ROWS[2],
    { layer: "CONSISTENCY", status: "failed", reason: "The layer stopped before it finished." },
  ],
  completeness_status: "checked",
};

export const SUMMARY_CASES = [
  { id: "live-complete", raw: SUMMARY_LIVE_COMPLETE },
  { id: "stub", raw: SUMMARY_STUB },
  { id: "rules-unverified", raw: SUMMARY_RULES_UNVERIFIED },
  { id: "completeness-not-checked", raw: SUMMARY_COMPLETENESS_NOT_CHECKED },
  { id: "failed-partial", raw: SUMMARY_FAILED_PARTIAL },
] as const;

/**
 * The ?layers= values the review page accepts in mock mode, so every case can be opened on any
 * mock document. Mock mode only: nothing reads this with the real backend on.
 */
export const SUMMARY_VARIANTS = {
  live: SUMMARY_LIVE_COMPLETE,
  stub: SUMMARY_STUB,
  unverified: SUMMARY_RULES_UNVERIFIED,
  unchecked: SUMMARY_COMPLETENESS_NOT_CHECKED,
  failed: SUMMARY_FAILED_PARTIAL,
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
  "doc-msa-pending": SUMMARY_RULES_UNVERIFIED,
  "doc-vendor-revision": SUMMARY_COMPLETENESS_NOT_CHECKED,
  "doc-employment-rereview": SUMMARY_LIVE_COMPLETE,
};
