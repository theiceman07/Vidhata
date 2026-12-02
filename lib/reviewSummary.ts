import { LAYER_NAMES, layerFromName } from "@/lib/layerNames";
import type { LayerRun, LayerStatus } from "@/lib/layers";

/**
 * The review summary for one draft, as GET /documents/{id}/review-summary is expected to return it.
 * The route is not built yet: the wire shape below is the frontend's working assumption, read through
 * adaptReviewSummary so that when the real reply lands only this file has to change.
 *
 * Nothing here is assumed to be fine. A field that is missing or malformed becomes "not recorded" (a
 * null count, a layer that did not run, completeness not checked, rules unverified), never a clean
 * result.
 */
export interface ReviewSummaryWire {
  document_id?: string;
  draft_version?: number;
  /** "live" for a real review. Anything else is treated as sample output. */
  mode?: string;
  layers?: { layer?: string; status?: string; findings?: number; ms?: number; reason?: string }[];
  /** Citation and verification gates: how many findings passed, how many were held back. */
  gate_counts?: { passed?: number; blocked?: number; total?: number };
  /** Findings by triage band. */
  triage?: { high?: number; medium?: number; low?: number };
  /** "checked", "gaps_found" or "not_checked". */
  completeness_status?: string;
  /**
   * Whether an advocate verified the statutory rules behind the checks. Read only when it is exactly
   * `true`. The backend does not send it yet, so every reply is read as unverified until it does.
   */
  advocate_verified?: boolean;
}

export type CompletenessStatus = "checked" | "gaps_found" | "not_checked";
export type RulesStatus = "verified" | "unverified";

export interface GateCounts {
  passed: number;
  blocked: number;
  total: number;
}

export interface TriageCounts {
  high: number;
  medium: number;
  low: number;
}

export interface ReviewSummary {
  documentId: string | null;
  draft: number | null;
  /** True unless the reply says it is a live review: stub and unknown modes are both sample output. */
  stub: boolean;
  /** Always seven, layers 0 to 6 in order. A layer the reply did not mention is "not_run". */
  layers: LayerRun[];
  /** Null when the reply gave no usable counts. Not the same as zero. */
  gates: GateCounts | null;
  triage: TriageCounts | null;
  completeness: CompletenessStatus;
  rules: RulesStatus;
}

const STATUSES: readonly LayerStatus[] = ["ran", "skipped", "failed", "not_run"];

const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

function adaptLayers(raw: ReviewSummaryWire["layers"]): LayerRun[] {
  const byIndex = new Map<number, NonNullable<ReviewSummaryWire["layers"]>[number]>();
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const index = typeof entry?.layer === "string" ? layerFromName(entry.layer) : null;
      if (index !== null && !byIndex.has(index)) byIndex.set(index, entry);
    }
  }
  return LAYER_NAMES.map(({ name, index }): LayerRun => {
    const entry = byIndex.get(index);
    const status = STATUSES.find((s) => s === entry?.status) ?? "not_run";
    const run: LayerRun = { layer: index, name, status };
    const findings = count(entry?.findings);
    // A layer that did not run raised nothing, so no count is carried for it.
    if (status === "ran" && findings !== null) run.findings = findings;
    const ms = count(entry?.ms);
    if (status === "ran" && ms !== null) run.ms = ms;
    if ((status === "skipped" || status === "failed") && typeof entry?.reason === "string" && entry.reason.trim()) {
      run.reason = entry.reason.trim();
    }
    return run;
  });
}

function adaptGates(raw: ReviewSummaryWire["gate_counts"]): GateCounts | null {
  const passed = count(raw?.passed);
  const blocked = count(raw?.blocked);
  if (passed === null || blocked === null) return null;
  return { passed, blocked, total: count(raw?.total) ?? passed + blocked };
}

function adaptTriage(raw: ReviewSummaryWire["triage"]): TriageCounts | null {
  const high = count(raw?.high);
  const medium = count(raw?.medium);
  const low = count(raw?.low);
  if (high === null || medium === null || low === null) return null;
  return { high, medium, low };
}

/** The one place the wire reply becomes what the screen draws. Null when the reply is not an object at all. */
export function adaptReviewSummary(raw: unknown): ReviewSummary | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const wire = raw as ReviewSummaryWire;
  return {
    documentId: typeof wire.document_id === "string" ? wire.document_id : null,
    draft: count(wire.draft_version),
    stub: wire.mode !== "live",
    layers: adaptLayers(wire.layers),
    gates: adaptGates(wire.gate_counts),
    triage: adaptTriage(wire.triage),
    completeness:
      wire.completeness_status === "checked" || wire.completeness_status === "gaps_found"
        ? wire.completeness_status
        : "not_checked",
    // Verified only on an explicit advocate-verified `true`: missing, false or any other value stays unverified.
    rules: wire.advocate_verified === true ? "verified" : "unverified",
  };
}

export const SAMPLE_OUTPUT_NOTE = "Sample output from the review stub. It is not a review of this contract.";
export const RULES_UNVERIFIED_NOTE =
  "The statutory rules behind these checks are not verified. Treat statutory results as unconfirmed.";
export const COMPLETENESS_NOT_CHECKED_NOTE =
  "Completeness was not checked on this draft, so missing clauses have not been looked for.";

/** What the reader must be told before trusting the rest. Empty only when nothing is sample, unverified or unchecked, which needs advocate-verified rules. */
export function summaryCaveats(s: ReviewSummary): string[] {
  const notes: string[] = [];
  if (s.stub) notes.push(SAMPLE_OUTPUT_NOTE);
  if (s.rules === "unverified") notes.push(RULES_UNVERIFIED_NOTE);
  if (s.completeness === "not_checked") notes.push(COMPLETENESS_NOT_CHECKED_NOTE);
  return notes;
}

/** All the notices as one line, separated by a middle dot. Empty string when there is none. */
export function caveatLine(s: ReviewSummary): string {
  return summaryCaveats(s).join(" · ");
}

/** True when the reader has nothing to be warned about. Only advocate-verified rules can get here. */
export function isCleanSummary(s: ReviewSummary): boolean {
  return summaryCaveats(s).length === 0 && s.layers.every((l) => l.status === "ran");
}

export function completenessLine(status: CompletenessStatus): string {
  if (status === "checked") return "Completeness checked";
  if (status === "gaps_found") return "Completeness checked, gaps found";
  return "Completeness not checked";
}

export function rulesLine(status: RulesStatus): string {
  return status === "verified" ? "Rules verified" : "Rules not verified";
}

export function gatesLine(gates: GateCounts | null): string {
  if (!gates) return "Gate counts not recorded";
  return `${gates.passed} passed · ${gates.blocked} held back · ${gates.total} total`;
}

/** Triage numbers are drawn only when the triage layer ran: otherwise they would describe a step that did not happen. */
export function triageLine(s: ReviewSummary): string {
  const triageRan = s.layers.find((l) => l.name === "TRIAGE")?.status === "ran";
  if (!triageRan) return "Triage did not run";
  if (!s.triage) return "Triage counts not recorded";
  return `High ${s.triage.high} · Medium ${s.triage.medium} · Low ${s.triage.low}`;
}

/**
 * How many findings the layers that ran recorded. It counts a recorded figure only, and is worded as a
 * count, never as "no issues": zero findings from checks that were unverified or skipped is not a clean bill.
 */
export function findingsLine(s: ReviewSummary): string {
  const counted = s.layers.filter((l) => l.status === "ran" && l.findings !== undefined);
  if (counted.length === 0) return "No finding counts recorded";
  const total = counted.reduce((sum, l) => sum + (l.findings ?? 0), 0);
  return `${total} ${total === 1 ? "finding" : "findings"} recorded by the layers that ran`;
}
