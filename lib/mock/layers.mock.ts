import { LAYER_NAMES } from "@/lib/layerNames";
import { MOCK_FINDING_ROWS } from "@/lib/mock/findings.mock";
import type { LayerRun, LayerStatus } from "@/lib/layers";

/**
 * MOCK. Per-layer results shaped like `layers: [{ layer, name, status, findings?, ms?, reason? }]`.
 * The backend has no route that returns this yet (the figures exist only in its audit log), so every
 * list here is a stand-in for one. Each list is a case the screen must draw truthfully; none is
 * worked out from a document's state.
 */

type Spec = [status: LayerStatus, extra?: Partial<Pick<LayerRun, "findings" | "ms" | "reason">>];

function layers(specs: Spec[]): LayerRun[] {
  return specs.map(([status, extra], i) => ({
    layer: LAYER_NAMES[i].index,
    name: LAYER_NAMES[i].name,
    status,
    ...extra,
  }));
}

/** Every layer ran on a draft with clauses. */
export const LAYERS_ALL_RAN: LayerRun[] = layers([
  ["ran", { findings: 0, ms: 410 }],
  ["ran", { findings: 1, ms: 120 }],
  ["ran", { findings: 2, ms: 980 }],
  ["ran", { findings: 1, ms: 640 }],
  ["ran", { findings: 0, ms: 530 }],
  ["ran", { findings: 0, ms: 310 }],
  ["ran", { findings: 0, ms: 15 }],
]);

/** One layer skipped, with the reason as recorded: the draft's own party could not be matched to the organisation. */
export const LAYERS_ONE_SKIPPED: LayerRun[] = layers([
  ["ran", { findings: 0, ms: 395 }],
  ["ran", { findings: 1, ms: 110 }],
  ["ran", { findings: 2, ms: 1020 }],
  ["ran", { findings: 1, ms: 700 }],
  ["skipped", { reason: "No party in the draft matched the organisation, so there was no side to score from." }],
  ["ran", { findings: 0, ms: 290 }],
  ["ran", { findings: 0, ms: 12 }],
]);

/** Layer 3 failed; the layers after it never started. */
export const LAYERS_FAILED_THEN_NOT_RUN: LayerRun[] = layers([
  ["ran", { findings: 0, ms: 402 }],
  ["ran", { findings: 1, ms: 118 }],
  ["ran", { findings: 2, ms: 955 }],
  ["failed", { reason: "The layer stopped before it finished." }],
  ["not_run"],
  ["not_run"],
  ["not_run"],
]);

/** A draft with no clauses: nothing to check, so nothing past intake ran. Must never read as "all ran". */
export const LAYERS_ZERO_CLAUSES: LayerRun[] = layers([
  ["ran", { findings: 0, ms: 38 }],
  ["skipped", { reason: "The draft has no clauses." }],
  ["skipped", { reason: "The draft has no clauses." }],
  ["skipped", { reason: "The draft has no clauses." }],
  ["skipped", { reason: "The draft has no clauses." }],
  ["skipped", { reason: "No findings to verify." }],
  ["skipped", { reason: "No findings to triage." }],
]);

/**
 * Every layer ran on the review document (doc-nda-first-pass), and each layer's count is the number of
 * its mock findings (lib/mock/findings.mock.ts): the advocate's own finding belongs to no layer.
 */
export const LAYERS_FIRST_PASS: LayerRun[] = LAYERS_ALL_RAN.map((l) => ({
  ...l,
  findings: MOCK_FINDING_ROWS.filter((r) => r.origin === "agent" && r.layer === l.layer).length,
}));

/** The cases, for the development page and the tests. */
export const LAYER_CASES = [
  { id: "all-ran", title: "All ran", layers: LAYERS_ALL_RAN, clauseCount: 12 },
  { id: "one-skipped", title: "One skipped, with its reason", layers: LAYERS_ONE_SKIPPED, clauseCount: 12 },
  { id: "failed", title: "One failed, the rest not run", layers: LAYERS_FAILED_THEN_NOT_RUN, clauseCount: 12 },
  { id: "zero-clauses", title: "A draft with no clauses", layers: LAYERS_ZERO_CLAUSES, clauseCount: 0 },
] as const;

/**
 * What the mock "recorded" for a document the client portal opens. A document with no entry has no
 * record, and the screen says so rather than assuming. Only documents the first pass really ran on
 * have one.
 */
// No per-layer counts: they are not recorded against these documents' own findings, and a client
// is never shown them. Only the status, and the reason where one was recorded.
const withoutCounts = (runs: LayerRun[]): LayerRun[] =>
  runs.map((run) => {
    const copy = { ...run };
    delete copy.findings;
    return copy;
  });

export const MOCK_LAYER_RUNS: Record<string, LayerRun[]> = {
  "doc-nda-settled": withoutCounts(LAYERS_ALL_RAN),
  "doc-nda-settled-2": withoutCounts(LAYERS_ALL_RAN),
  "doc-msa-pending": withoutCounts(LAYERS_ONE_SKIPPED),
  "doc-vendor-revision": withoutCounts(LAYERS_ALL_RAN),
  "doc-employment-rereview": withoutCounts(LAYERS_ALL_RAN),
  "doc-nda-executed": withoutCounts(LAYERS_ALL_RAN),
  "doc-nda-first-pass": LAYERS_FIRST_PASS,
};
