/**
 * What state a document's review is in, and the words for it.
 *
 * Three rules sit behind every line here (Tejaswi, 18 Dec):
 *  1. A finding the agent raised reads as unverified until an advocate settles it (showsUnverifiedLabel).
 *  2. "Reviewed with no findings" never reads as clean, safe or verified.
 *  3. A stub review always carries the "Sample review" label.
 *
 * The state comes from the server. When the server says nothing, or says something
 * this file does not know, the state is "not_recorded" and the screen claims nothing
 * about the review. An unknown value is never read as "reviewed" and never as "no findings".
 */

export const REVIEW_STATES = [
  "not_reviewed",
  "in_review",
  "reviewed",
  "reviewed_no_findings",
  "could_not_verify",
  "failed",
  "not_recorded",
] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export type ReviewMode = "stub" | "real" | "not_recorded";

export interface ReviewStateReading {
  state: ReviewState;
  /** Where the findings came from. Anything but exactly "real" is treated as a sample. */
  mode: ReviewMode;
  /** The server's plain-words reason, for could_not_verify and failed. Null otherwise. */
  reason: string | null;
}

/** The label every finding carries. One word, one place, so it cannot drift between screens. */
export const UNVERIFIED_LABEL = "Unverified";

/**
 * Whether a finding carries the Unverified label (Tejaswi, 18 Dec): only a finding the review
 * agent raised that no advocate has settled yet. Not an advocate-added finding, not a settled one
 * (it shows its decision and date as it does today), and never the client's copy.
 */
export function showsUnverifiedLabel(finding: { source: string; disposition: string }): boolean {
  return finding.source === "pipeline" && finding.disposition === "pending";
}

/** The label a stub review carries. */
export const SAMPLE_REVIEW_LABEL = "Sample review";

const MAX_REASON = 240;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** A reason is shown only as plain words: one line, no markup, bounded in length. */
function cleanReason(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const one = v.replace(/<[^>]*>/g, " ").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim();
  if (!one) return null;
  return one.length > MAX_REASON ? `${one.slice(0, MAX_REASON - 1)}…` : one;
}

/**
 * Reads the review state out of a reply. `findingCount` is the number of findings in the reply,
 * and is what separates "reviewed" from "reviewed with no findings": a "reviewed" reply that
 * carries none is the no-findings state, and a "reviewed_no_findings" reply that carries some
 * is read as "reviewed", because the findings on screen are the fact.
 */
export function readReviewState(reply: unknown, findingCount: number): ReviewStateReading {
  if (!isRecord(reply)) return { state: "not_recorded", mode: "not_recorded", reason: null };
  const mode: ReviewMode =
    reply.mode === "real" ? "real" : reply.mode === "stub" ? "stub" : "not_recorded";
  const raw = typeof reply.state === "string" ? reply.state : "";
  const reason = cleanReason(reply.reason);

  let state: ReviewState;
  switch (raw) {
    case "not_reviewed":
    case "in_review":
    case "could_not_verify":
    case "failed":
      state = raw;
      break;
    case "reviewed":
    case "reviewed_no_findings":
      state = findingCount > 0 ? "reviewed" : "reviewed_no_findings";
      break;
    default:
      state = "not_recorded";
  }
  return { state, mode, reason: state === "could_not_verify" || state === "failed" ? reason : null };
}

/** True when the findings on screen are samples. Only an explicit "real" is not. */
export function isSampleReview(mode: ReviewMode): boolean {
  return mode !== "real";
}

/**
 * The sentence for a state. This is the client-facing wording, so it is the text Tejaswi
 * approves in the pull request before any merge.
 */
export function reviewStateLine(reading: ReviewStateReading): string {
  switch (reading.state) {
    case "not_reviewed":
      return "Not reviewed yet. Nothing in this draft has been checked.";
    case "in_review":
      return "The review is running. No findings are shown until it ends.";
    case "reviewed":
      return "The automatic review raised findings. They are not yet vetted by a legal expert.";
    case "reviewed_no_findings":
      return "The automatic review raised no findings. This does not mean the draft is clean, safe or verified. A legal expert has not vetted it.";
    case "could_not_verify":
      return `Some checks could not be completed, so this review is incomplete. Read the draft as unchecked.${
        reading.reason ? ` Reason: ${reading.reason}` : ""
      }`;
    case "failed":
      return `The review did not run, so nothing was checked.${reading.reason ? ` Reason: ${reading.reason}` : ""}`;
    case "not_recorded":
      return "The review state is not recorded, so nothing is claimed about this draft.";
  }
}

/** The line over an empty findings list. Never says "clean", "safe" or "verified". */
export function emptyFindingsLine(state: ReviewState): string {
  switch (state) {
    case "reviewed_no_findings":
      return "The automatic review raised no findings. That is not a finding that the draft is sound.";
    case "reviewed":
    case "not_recorded":
      return "No findings are listed. This does not mean the draft is clean, safe or verified.";
    case "not_reviewed":
      return "Not reviewed yet.";
    case "in_review":
      return "The review is running.";
    case "could_not_verify":
      return "The review is incomplete, so an empty list says nothing about the draft.";
    case "failed":
      return "The review did not run, so an empty list says nothing about the draft.";
  }
}
