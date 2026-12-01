import { LAYER_NAMES, type LayerName } from "@/lib/layerNames";
import type { PipelineLayer } from "@/lib/types";

/**
 * What happened in each pipeline layer (0 to 6) on one draft, as a list the screen draws as it is.
 *
 * A layer is "ran" only when something recorded that it ran. Nothing here works a status out from
 * the document's own state: a draft that has been screened is not thereby a draft whose seven layers
 * all ran. `findings`, `ms` and `reason` are shown only when given.
 */
export type LayerStatus = "ran" | "skipped" | "failed" | "not_run";

export interface LayerRun {
  layer: PipelineLayer;
  name: LayerName;
  status: LayerStatus;
  /** Findings this layer raised. Advocate screens only: a client is never told which layer raised what. */
  findings?: number;
  ms?: number;
  /** Why it was skipped or failed, as recorded. Kept out of the screen for a failed layer (see layerNote). */
  reason?: string;
}

/**
 * What a screen says of a failed layer. A recorded reason for a failure may be an exception name or
 * worse, so it is never drawn: this fixed line is, for the client's screen and the advocate's alike.
 */
export const LAYER_FAILED_MESSAGE = "This layer did not finish. Re-run the review.";

/**
 * The one line a screen may draw under a layer, or null. A failed layer gets LAYER_FAILED_MESSAGE and
 * nothing it was recorded with; a skipped layer gets its recorded reason (a plain sentence); the rest get none.
 */
export function layerNote(run: Pick<LayerRun, "status" | "reason">): string | null {
  if (run.status === "failed") return LAYER_FAILED_MESSAGE;
  if (run.status === "skipped") return run.reason?.trim() || null;
  return null;
}

export const LAYER_STATUS_LABEL: Record<LayerStatus, string> = {
  ran: "Ran",
  skipped: "Skipped",
  failed: "Failed",
  not_run: "Not run",
};

/** The seven layers in order, each with its name, from the one list of names. */
export const ALL_LAYER_NUMBERS: readonly PipelineLayer[] = LAYER_NAMES.map((l) => l.index);

/** A layer list is usable only when it names every layer 0 to 6 exactly once, in order. */
export function isCompleteLayerList(layers: readonly LayerRun[]): boolean {
  return layers.length === 7 && layers.every((l, i) => l.layer === i && l.name === LAYER_NAMES[i].name);
}

export interface LayerSummary {
  /** True only when every layer ran and there was something for them to check. */
  allRan: boolean;
  ran: number;
  skipped: number;
  failed: number;
  notRun: number;
  /** One plain sentence. Never says "all" unless allRan. */
  text: string;
}

/**
 * The sentence above the list. "All 7 layers ran" is said only when all seven are recorded as having
 * run and the draft has clauses; a draft with no clauses had nothing for the layers to check, and says so.
 */
export function summariseLayers(layers: readonly LayerRun[], clauseCount: number): LayerSummary {
  const count = (s: LayerStatus) => layers.filter((l) => l.status === s).length;
  const ran = count("ran");
  const skipped = count("skipped");
  const failed = count("failed");
  const notRun = count("not_run");
  const allRan = isCompleteLayerList(layers) && ran === 7 && clauseCount > 0;
  let text: string;
  if (allRan) {
    text = `All 7 layers ran on the ${clauseCount} ${clauseCount === 1 ? "clause" : "clauses"}.`;
  } else if (clauseCount === 0) {
    text = "This draft has no clauses, so there was nothing for the layers to check.";
  } else {
    const parts = [
      `${ran} of ${layers.length} layers ran`,
      skipped ? `${skipped} skipped` : null,
      failed ? `${failed} failed` : null,
      notRun ? `${notRun} not run` : null,
    ].filter(Boolean);
    text = `${parts.join(", ")}.`;
  }
  return { allRan, ran, skipped, failed, notRun, text };
}

/**
 * The line for sample (mock) data: it says the layers are SHOWN as ran, never that they ran. With
 * every layer recorded as ran it is "Sample: 7 layers shown as ran"; otherwise it counts what did not.
 * Backend mode does not use it: it says what was recorded (summariseLayers).
 */
export function sampleLayersLine(layers: readonly LayerRun[], clauseCount: number): string {
  const s = summariseLayers(layers, clauseCount);
  if (clauseCount === 0) return `Sample: ${s.text}`;
  if (s.ran === layers.length) return `Sample: ${layers.length} layers shown as ran`;
  const parts = [
    `${s.ran} of ${layers.length} layers shown as ran`,
    s.skipped ? `${s.skipped} skipped` : null,
    s.failed ? `${s.failed} failed` : null,
    s.notRun ? `${s.notRun} not run` : null,
  ].filter(Boolean);
  return `Sample: ${parts.join(", ")}`;
}
