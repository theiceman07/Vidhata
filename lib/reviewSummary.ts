import { LAYER_FAILED_MESSAGE } from "@/lib/layers";

/**
 * The review summary for one draft, in the six-layer shape the backend's review-summary reply is
 * documented to have (R2_intake, R3_R4_R5_rules, R6_consistency, R7_asymmetry, R8_citation_gate,
 * R9_triage). The frontend does not call that route: with the real backend on, the screen says "not
 * recorded yet". The mock fixtures are the only source, read through adaptReviewSummary so that when the
 * route is wired only this file has to change.
 *
 * Nothing here is assumed to be fine. A field that is missing or malformed reads as "not recorded": a
 * layer that did not run, rules unverified, completeness not checked. Rules count as verified only when
 * the rules layer's review_status is exactly "complete".
 */
export interface ReviewSummaryWire {
  reviewed?: boolean;
  /** "strict" or "advocate_review". Anything else is not recorded. */
  mode?: string;
  layers?: {
    key?: string;
    ran?: boolean;
    /** completed | partial | assessed | deferred | not_assessed (and failed, when a layer did not finish). */
    status?: string;
    findings?: number;
    skipped_because?: string;
    /** Rules layer: complete | partial_unverified_rules | no_rules_verified. */
    review_status?: string;
    /** Rules layer: checked | skipped_unverified_in_strict_mode | no_required_clause_list. */
    completeness_status?: string;
  }[];
  gate?: { screened?: number; passed?: number; blocked?: number; corpus?: string | null };
  triage?: { tier?: string | null; score?: number | null; provisional?: boolean; assessment_complete?: boolean | null };
}

export const SUMMARY_LAYERS = [
  { key: "R2_intake", label: "Intake" },
  { key: "R3_R4_R5_rules", label: "Rules" },
  { key: "R6_consistency", label: "Consistency" },
  { key: "R7_asymmetry", label: "Risk asymmetry" },
  { key: "R8_citation_gate", label: "Citation gate" },
  { key: "R9_triage", label: "Triage" },
] as const;

export type SummaryLayerKey = (typeof SUMMARY_LAYERS)[number]["key"];
export type SummaryMode = "strict" | "advocate_review";
export type LayerStatusWord =
  | "completed"
  | "partial"
  | "assessed"
  | "deferred"
  | "not_assessed"
  | "failed"
  | "not_run"
  /** A status word this code does not know, or none. Always neutral, never green. */
  | "unrecognised";

/**
 * Whether the backend's "assessed" (the asymmetry layer's word for a full read) is a terminal, complete
 * status. It is, for that layer only (Tejaswi's decision): on any other layer "assessed" draws neutral and
 * does not count as a completed layer.
 */
export const ASSESSED_IS_TERMINAL = true;

/** True when this layer's status is a terminal complete one. */
const concluded = (key: SummaryLayerKey, status: LayerStatusWord, assessedIsTerminal: boolean): boolean =>
  status === "completed" || (status === "assessed" && key === "R7_asymmetry" && assessedIsTerminal);
export type RulesReviewStatus = "complete" | "partial_unverified_rules" | "no_rules_verified" | "not_recorded";
export type CompletenessStatus = "checked" | "skipped_unverified_in_strict_mode" | "no_required_clause_list" | "not_recorded";
export type GateCorpus = "stub" | "database";
export type TriageTier = "standard" | "enhanced" | "senior_counsel";
/** What colour a layer may be drawn in. Only "done" is green. */
export type LayerTone = "done" | "caution" | "neutral";

export interface SummaryLayer {
  key: SummaryLayerKey;
  label: string;
  status: LayerStatusWord;
  /** Raised findings, only when the layer gave a count. */
  findings?: number;
  tone: LayerTone;
  /** True when the layer reached a terminal complete status (completed, or assessed on the asymmetry layer). */
  completed: boolean;
  /** A short note drawn on the chip itself, for example that the citation gate ran on a stub corpus. */
  note?: string;
}

export interface GateCounts {
  screened: number | null;
  passed: number | null;
  blocked: number | null;
  corpus: GateCorpus | null;
}

export interface TriageResult {
  tier: TriageTier;
  score: number | null;
  provisional: boolean;
}

export interface ReviewSummary {
  reviewed: boolean;
  mode: SummaryMode | null;
  /** Always six, in order. A layer the reply did not mention is "not_run". */
  layers: SummaryLayer[];
  rules: { reviewStatus: RulesReviewStatus; completeness: CompletenessStatus };
  /** Null when the reply carried no gate counts at all. */
  gate: GateCounts | null;
  triage: TriageResult | null;
}

const STATUS_WORDS: readonly LayerStatusWord[] = ["completed", "partial", "assessed", "deferred", "not_assessed", "failed"];
const REVIEW_STATUSES: readonly RulesReviewStatus[] = ["complete", "partial_unverified_rules", "no_rules_verified"];
const COMPLETENESS_STATUSES: readonly CompletenessStatus[] = [
  "checked",
  "skipped_unverified_in_strict_mode",
  "no_required_clause_list",
];
const TIERS: readonly TriageTier[] = ["standard", "enhanced", "senior_counsel"];

const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const pick = <T extends string>(list: readonly T[], v: unknown): T | null => list.find((x) => x === v) ?? null;

export const STATUS_LABEL: Record<LayerStatusWord, string> = {
  completed: "Completed",
  partial: "Partial",
  assessed: "Assessed",
  deferred: "Deferred",
  not_assessed: "Not assessed",
  failed: "Failed",
  not_run: "Not run",
  unrecognised: "Status not recognised",
};

export const GATE_STUB_NOTE = "Stub corpus, not statute text";
export const GATE_CORPUS_UNKNOWN_NOTE = "Corpus not recorded";

/**
 * Green only for a layer that concluded: completed, or assessed on the asymmetry layer. The rules layer is
 * green only when its review_status is complete, and the citation gate only when its corpus is the statute
 * database: on a stub or an unrecorded corpus it is amber. Partial, deferred and failed are "caution";
 * assessed on any other layer, not assessed, not run and unrecognised are neutral.
 */
function toneFor(
  key: SummaryLayerKey,
  status: LayerStatusWord,
  ctx: { rulesAreVerified: boolean; corpus: GateCorpus | null; assessedIsTerminal: boolean },
): LayerTone {
  if (concluded(key, status, ctx.assessedIsTerminal)) {
    if (key === "R3_R4_R5_rules" && !ctx.rulesAreVerified) return "caution";
    if (key === "R8_citation_gate" && ctx.corpus !== "database") return "caution";
    return "done";
  }
  if (status === "partial" || status === "deferred" || status === "failed") return "caution";
  return "neutral";
}

/** The one place the wire reply becomes what the screen draws. Null when the reply is not an object at all. */
export function adaptReviewSummary(
  raw: unknown,
  { assessedIsTerminal = ASSESSED_IS_TERMINAL }: { assessedIsTerminal?: boolean } = {},
): ReviewSummary | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const wire = raw as ReviewSummaryWire;
  const entries = new Map<string, NonNullable<ReviewSummaryWire["layers"]>[number]>();
  if (Array.isArray(wire.layers)) {
    for (const e of wire.layers) if (typeof e?.key === "string" && !entries.has(e.key)) entries.set(e.key, e);
  }
  const rulesEntry = entries.get("R3_R4_R5_rules");
  const reviewStatus = pick(REVIEW_STATUSES, rulesEntry?.review_status) ?? "not_recorded";
  const completeness = pick(COMPLETENESS_STATUSES, rulesEntry?.completeness_status) ?? "not_recorded";
  const verified = reviewStatus === "complete";

  const g = wire.gate;
  const corpus = pick(["stub", "database"] as const, g?.corpus);
  const gate: GateCounts | null =
    typeof g === "object" && g !== null && (count(g.screened) !== null || count(g.passed) !== null || corpus)
      ? { screened: count(g.screened), passed: count(g.passed), blocked: count(g.blocked), corpus }
      : null;

  const layers = SUMMARY_LAYERS.map(({ key, label }): SummaryLayer => {
    const entry = entries.get(key);
    // ran:false means the whole layer was skipped, whatever status word came with it. A status word that
    // is missing or not one of the known ones is "unrecognised", never read as a good state.
    const status: LayerStatusWord =
      !entry || entry.ran === false ? "not_run" : (pick(STATUS_WORDS, entry.status) ?? "unrecognised");
    const completed = concluded(key, status, assessedIsTerminal);
    const layer: SummaryLayer = {
      key,
      label,
      status,
      completed,
      tone: toneFor(key, status, { rulesAreVerified: verified, corpus, assessedIsTerminal }),
    };
    const findings = count(entry?.findings);
    if (status !== "not_run" && findings !== null) layer.findings = findings;
    if (key === "R8_citation_gate" && status !== "not_run" && corpus !== "database") {
      layer.note = corpus === "stub" ? GATE_STUB_NOTE : GATE_CORPUS_UNKNOWN_NOTE;
    }
    return layer;
  });

  const t = wire.triage;
  const tier = pick(TIERS, t?.tier);
  const triage: TriageResult | null =
    typeof t === "object" && t !== null && tier
      ? { tier, score: typeof t.score === "number" ? t.score : null, provisional: t.provisional !== false }
      : null;

  return {
    reviewed: wire.reviewed !== false,
    mode: pick(["strict", "advocate_review"] as const, wire.mode),
    layers,
    rules: { reviewStatus, completeness },
    gate,
    triage,
  };
}

/** True only when the rules layer's review_status is "complete". The one definition of verified. */
export const rulesVerified = (s: ReviewSummary): boolean => s.rules.reviewStatus === "complete";

/** How many of the six layers did not reach a terminal complete status. Not run and unrecognised count. */
export const layersNotCompleted = (s: ReviewSummary): number => s.layers.filter((l) => !l.completed).length;

/** True only when all six layers completed, the rules are verified and completeness says it was checked. */
export const completenessChecked = (s: ReviewSummary): boolean =>
  layersNotCompleted(s) === 0 && rulesVerified(s) && s.rules.completeness === "checked";

export const RULES_UNVERIFIED_NOTE =
  "The statutory rules behind these checks are not verified. Treat statutory results as unconfirmed.";
export const COMPLETENESS_UNVERIFIED_NOTE = "Completeness was not checked because the rules are unverified.";
export const COMPLETENESS_NO_LIST_NOTE = "Completeness was not checked: this contract type has no required-clause list.";
export const COMPLETENESS_NOT_CHECKED_NOTE = "Completeness was not checked on this draft.";
export const STUB_CORPUS_NOTE = "Citations were checked against a stub corpus: a short list of section ids, not statute text.";
export const FOR_ADVOCATE_REVIEW_LABEL = "For advocate review";

export function completenessNotConfirmedNote(n: number): string {
  return `Completeness not confirmed: ${n} ${n === 1 ? "layer" : "layers"} did not complete.`;
}

/**
 * The reason completeness is not confirmed, or null when it was checked. A layer that did not complete
 * comes first; only when all six completed do the rules and the required-clause list decide the wording.
 */
export function completenessNote(s: ReviewSummary): string | null {
  if (completenessChecked(s)) return null;
  const notCompleted = layersNotCompleted(s);
  if (notCompleted > 0) return completenessNotConfirmedNote(notCompleted);
  if (!rulesVerified(s)) return COMPLETENESS_UNVERIFIED_NOTE;
  return s.rules.completeness === "no_required_clause_list" ? COMPLETENESS_NO_LIST_NOTE : COMPLETENESS_NOT_CHECKED_NOTE;
}

/**
 * What the reader must be told before trusting the rest, in order. When the rules are unverified the
 * completeness reason is already in the Completeness row, so it is not repeated here.
 */
export function summaryCaveats(s: ReviewSummary): string[] {
  const notes: string[] = [];
  if (!rulesVerified(s)) notes.push(RULES_UNVERIFIED_NOTE);
  else {
    const completeness = completenessNote(s);
    if (completeness) notes.push(completeness);
  }
  if (s.gate?.corpus === "stub") notes.push(STUB_CORPUS_NOTE);
  if (s.layers.some((l) => l.status === "failed")) notes.push(LAYER_FAILED_MESSAGE);
  return notes;
}

/** All the notices as one line, separated by a middle dot. Empty string when there is none. */
export function caveatLine(s: ReviewSummary): string {
  return summaryCaveats(s).join(" · ");
}

/**
 * The clean state: rules verified, completeness checked, every layer concluded (green), citations not
 * checked against a stub corpus. Reachable only through a rules layer with review_status "complete".
 */
export function isCleanSummary(s: ReviewSummary): boolean {
  return s.reviewed && completenessChecked(s) && s.gate?.corpus === "database" && s.layers.every((l) => l.tone === "done");
}

/** One plain sentence over the chips. "All 6 layers completed" is said only for the clean state. */
export function layersHeadline(s: ReviewSummary, clauseCount: number): string {
  if (!s.reviewed) return "No review recorded for this draft.";
  if (clauseCount === 0) return "This draft has no clauses, so there was nothing for the layers to check.";
  if (isCleanSummary(s)) return `All 6 layers completed on the ${clauseCount} ${clauseCount === 1 ? "clause" : "clauses"}.`;
  const done = s.layers.filter((l) => l.tone === "done").length;
  const unconfirmed = s.layers.filter((l) => l.status === "completed" && l.tone !== "done").length;
  const n = (status: LayerStatusWord) => s.layers.filter((l) => l.status === status).length;
  const unconcludedAssessed = s.layers.filter((l) => l.status === "assessed" && !l.completed).length;
  const parts = [
    `${done} of 6 layers completed`,
    n("partial") ? `${n("partial")} partial` : null,
    n("deferred") ? `${n("deferred")} deferred` : null,
    n("failed") ? `${n("failed")} failed` : null,
    // A concluded "assessed" is already in the completed count.
    unconcludedAssessed ? `${unconcludedAssessed} assessed` : null,
    n("not_assessed") ? `${n("not_assessed")} not assessed` : null,
    n("unrecognised") ? `${n("unrecognised")} status not recognised` : null,
    n("not_run") ? `${n("not_run")} not run` : null,
    // Completed on paper but not drawn green: rules layer on unverified rules, citation gate on a stub corpus.
    unconfirmed ? `${unconfirmed} not confirmed` : null,
  ].filter(Boolean);
  return `${parts.join(", ")}.`;
}

export function rulesLine(s: ReviewSummary): string {
  if (rulesVerified(s)) return "Rules verified";
  return s.rules.reviewStatus === "partial_unverified_rules"
    ? "Rules partly verified, the rest not yet verified"
    : "Rules not yet verified";
}

/** "Completeness checked" only when the rules are verified and completeness says checked. */
export function completenessLine(s: ReviewSummary): string {
  return completenessNote(s) ?? "Completeness checked";
}

export function gateLine(g: GateCounts | null): string {
  if (!g || g.screened === null || g.passed === null || g.blocked === null) return "Gate counts not recorded";
  const corpus = g.corpus === "stub" ? "stub corpus" : g.corpus === "database" ? "statute database" : "corpus not recorded";
  return `${g.passed} passed · ${g.blocked} withheld · ${g.screened} screened · ${corpus}`;
}

export function triageLine(s: ReviewSummary): string {
  const triage = s.layers.find((l) => l.key === "R9_triage");
  if (!triage || triage.status === "not_run") return "Triage did not run";
  if (!s.triage) return "Triage tier not recorded";
  const tier = { standard: "Standard", enhanced: "Enhanced", senior_counsel: "Senior counsel" }[s.triage.tier];
  return `${tier} review tier${s.triage.provisional ? " · provisional" : ""}`;
}

/**
 * Findings the layers recorded. With rules not verified and none recorded it says so in the words the
 * backend asks for, and never "no issues": nothing was checked, so zero is not a result.
 */
export function findingsLine(s: ReviewSummary): string {
  const counted = s.layers.filter((l) => l.findings !== undefined);
  const total = counted.reduce((sum, l) => sum + (l.findings ?? 0), 0);
  const word = total === 1 ? "finding" : "findings";
  if (!rulesVerified(s)) {
    return total === 0 ? "Rules not yet verified; nothing was checked" : `${total} ${word} recorded, on rules not yet verified`;
  }
  return counted.length === 0 ? "No finding counts recorded" : `${total} ${word} recorded by the layers that ran`;
}
