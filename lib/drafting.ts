/**
 * The Drafting Agent's call and answer, as agreed with Poornaa (Claude outputs/integration-contract-draft-2026-11-29.md,
 * section 1a): POST /documents/{doc_id}/draft. Synchronous; works in `drafted` or `revision_in_progress`;
 * saves a version when `preview` is false and does not change the document state.
 *
 * The exact key names inside `markers`, `questions`, `skipped` and `report` are the contract's
 * "full list in Poornaa's doc"; the shapes here are the frontend's reading of them and are the one
 * place to change when that list is in hand.
 */

/** Where notices under the agreement go for one party (backend party-notice-details). */
export interface PartyNotice {
  address: string;
  email: string;
  /** Optional: left out of the request when empty. */
  contact_person?: string;
}

/** One listed party in `parties` (backend #74): the company, a founder or an investor. */
export interface ListedParty {
  name: string;
  /** Company and investors only; left out when empty. */
  description?: string;
  notice: PartyNotice;
}

export interface PartiesRequest {
  company?: ListedParty;
  founders?: ListedParty[];
  investors?: ListedParty[];
}

export interface DraftRequest {
  /** Two-party contracts only. Founders', SHA and Pre-SHA send `parties` and leave both out. */
  disclosing_party?: string;
  receiving_party?: string;
  parties?: PartiesRequest;
  /** Notice details per party. Sent for every contract except the Offer Letter. */
  disclosing_party_notice?: PartyNotice;
  receiving_party_notice?: PartyNotice;
  /** ISO date, YYYY-MM-DD. */
  effective_date: string;
  term_months: number;
  /** The deal city. It also sets the State for stamp duty. */
  seat: string;
  /** NDAs only. */
  mutual?: boolean;
  /** Every other answer, keyed by the slot name from `questions`. The stamp-duty State comes from `seat` only. */
  terms?: Record<string, string>;
  /** True while the client answers questions (nothing saved); false saves a version. */
  preview?: boolean;
}

export type StampStatus = "verified" | "check" | "to_be_confirmed" | "not_mapped" | "no_state" | "no_map";

export interface StampDuty {
  state: string | null;
  status: StampStatus;
  article: string | null;
  duty: string | null;
  source: string | null;
  message: string | null;
  /** Whether e-stamping is available or required in the State, as the row says it. */
  e_stamping?: string | null;
  /** Whether the document must be registered, as the row says it. */
  registration?: string | null;
}

export interface DraftClause {
  clause_no: string;
  heading: string;
  text: string;
  /** The server's client reply may leave this off a clause; then the draft's own tier is used, or nothing. */
  source_tier?: string;
}

export interface DraftQuestion {
  /** The slot name: the key to answer it under in `terms`. */
  slot: string;
  prompt: string;
  /** "yes_no", "choice" or "value", as the server sends it. Anything else is asked as a value. */
  kind?: string;
  /** The choices for a "choice" question. */
  options?: string[];
  /** The clause card's default, used in the draft (as a DEFAULT marker) until the client answers. */
  default?: string | null;
  /** "missing" (nothing in the draft yet) or "default" (the card's default is in the draft). */
  status?: string;
}

export interface DraftQuestionGroup {
  /** One of QUESTION_TOPICS, as the backend writes it. The screen shows it as given and adds no label of its own. */
  topic: string;
  questions: DraftQuestion[];
}

/** The backend's question topics, in the order it gives them. The screen reads `topic` as sent; this list is for the mock and the tests. */
export const QUESTION_TOPICS = [
  "Parties and the business",
  "Money and payment",
  "Scope and performance",
  "Shares, vesting and transfers",
  "Intellectual property and confidentiality",
  "Term and termination",
  "Disputes and signing",
  "Other terms",
] as const;

export interface MarkerCounts {
  to_be_confirmed: number;
  default: number;
  advocate: number;
}

/** A clause card left out, with why. The backend sends no heading: the reason says it, e.g. "optional clause: 'personal_data_shared' not given for this deal". */
export interface SkippedClause {
  card_id: string;
  reason: string;
}

/** HTTP 200. */
export interface DraftResult {
  /** The full draft, markers intact. */
  text: string;
  /** The banner: "Draft for Advocate Settlement ...". */
  draft_label: string;
  /** One tier for the whole draft, as the server sends it once. */
  source_tier?: string;
  clauses: DraftClause[];
  /** Open blanks, grouped by topic. */
  questions: DraftQuestionGroup[];
  stamp_duty: StampDuty;
  markers: MarkerCounts;
  /** True only when no marker is left. */
  complete: boolean;
  skipped: SkippedClause[];
  /** Short plain lines for the advocate, e.g. "NDA-09: check '...'", "Cross-reference: ...". Shown as written. */
  notes: string[];
  report: string | null;
  /** Null when nothing was saved. */
  version_no: number | null;
  saved: boolean;
}

/**
 * What the screens can be given. The backend's client reply carries none of stamp_duty, skipped, notes or
 * report, so a screen hides that part when it is missing. The mock always sends all four.
 */
export type ClientDraftResult = Omit<DraftResult, "stamp_duty" | "skipped" | "notes" | "report"> &
  Partial<Pick<DraftResult, "stamp_duty" | "skipped" | "notes" | "report">>;

/**
 * Every error body from /draft is wrapped in `detail`. Three shapes, for 422 and 409:
 *  - "validation": FastAPI's own, for a missing or out-of-range field: `{ detail: [{ loc, msg }] }`.
 *  - "refused": ours, `{ detail: { message, issues } }`, for details that are valid but wrong ("Please correct
 *    the deal details.") or a draft that cannot be released ("The draft could not be released for review.").
 *  - "text": `{ detail: "text" }`, for "contract type not available" (422) and the state conflict (409).
 * None carries any draft text. The screen shows the response's own words; it supplies none.
 */
export interface ValidationDetail {
  /** Where the error is, e.g. ["body", "term_months"]. */
  loc: (string | number)[];
  msg: string;
}

export type DraftRefusal =
  | { kind: "validation"; detail: ValidationDetail[] }
  | { kind: "refused"; message: string; issues: string[] }
  | { kind: "text"; text: string }
  /** Not an error body: a 200 from a backend whose drafting is still the stub. Nothing of it is kept. */
  | { kind: "test_mode"; text: string }
  /**
   * Not an error body either: a 200 to a client before sign-off. The server sends no draft wording
   * (`text` null, `clauses` empty), its own `withheld` line and the questions still open.
   */
  | { kind: "held"; text: string; questions: DraftQuestionGroup[] };

export type DraftErrorStatus = 422 | 409;

export type DraftOutcome =
  | { ok: true; result: ClientDraftResult }
  /** `status` is 200 only for "test_mode" and "held". */
  | { ok: false; status: DraftErrorStatus | 200; refusal: DraftRefusal };

export const MESSAGE_TEST_MODE = "The drafting service is in test mode. This is not a real draft.";

/** The fields only the real Drafting Agent sends; the backend's stub sends none of them. */
const REAL_DRAFT_FIELDS = ["text", "questions", "stamp_duty", "markers", "complete", "skipped", "notes", "report", "version_no", "saved"];

/**
 * True for the stub's reply: a label and a clause list with not one of the real draft fields. A reply
 * that has some of them and lacks others is a broken reply, not test mode.
 */
export function isStubReply(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const b = body as Record<string, unknown>;
  return typeof b.draft_label === "string" && Array.isArray(b.clauses) && REAL_DRAFT_FIELDS.every((f) => !(f in b));
}

/** The backend can pass its validator's raw report through as `detail`. It is never shown. */
const VALIDATOR_DUMP = /^\s*\d+ validation errors? for /;
const MESSAGE_CORRECT_DEAL_DETAILS = "Please correct the deal details.";

/**
 * Reads the body of a 422 or 409 into one of the three shapes, or null when it is none of them (then
 * the caller treats it as a failure, not as a refusal it can draw). Only the wrapped `detail` is read:
 * a top-level `{ message, issues }` is not a shape.
 */
export function readRefusal(body: unknown): DraftRefusal | null {
  if (typeof body !== "object" || body === null) return null;
  const detail = (body as Record<string, unknown>).detail;
  if (typeof detail === "string") {
    if (!detail.trim()) return null;
    return { kind: "text", text: VALIDATOR_DUMP.test(detail) ? MESSAGE_CORRECT_DEAL_DETAILS : detail };
  }
  if (Array.isArray(detail)) {
    const out: ValidationDetail[] = [];
    for (const d of detail) {
      if (typeof d !== "object" || d === null) return null;
      const { loc, msg } = d as Record<string, unknown>;
      if (!Array.isArray(loc) || typeof msg !== "string") return null;
      out.push({ loc: loc.filter((x): x is string | number => typeof x === "string" || typeof x === "number"), msg });
    }
    return { kind: "validation", detail: out };
  }
  if (typeof detail === "object" && detail !== null) {
    const { message, issues } = detail as Record<string, unknown>;
    if (typeof message !== "string") return null;
    return { kind: "refused", message, issues: Array.isArray(issues) ? issues.filter((i): i is string => typeof i === "string") : [] };
  }
  return null;
}

/** The field a validation error is about: its `loc` without the leading "body", joined with dots ("term_months"). Empty when there is none. */
export function fieldOfLoc(loc: readonly (string | number)[]): string {
  const parts = loc[0] === "body" ? loc.slice(1) : loc;
  return parts.join(".");
}

// ---------------------------------------------------------------------------- markers

export type MarkerKind = "to_be_confirmed" | "default" | "advocate";

/**
 * The three markers of the backend's MARKER_RE (drafting/guard.py), with the text after the colon.
 * The backend caps the text at 200 characters; some library markers run longer (NDA 18.2, Vendor 25.2),
 * so the screen reads up to 2,000 and still highlights them. Display only: the counts come from the server.
 */
export const MARKER_RE = /\[\[(TO BE CONFIRMED|DEFAULT|ADVOCATE)(?::([^\[\]\n]{0,2000}))?\]\]/g;

const KIND_OF: Record<string, MarkerKind> = {
  "TO BE CONFIRMED": "to_be_confirmed",
  DEFAULT: "default",
  ADVOCATE: "advocate",
};

export type DraftSegment =
  | { kind: "text"; text: string }
  | { kind: "marker"; marker: MarkerKind; raw: string; detail: string };

/** Splits a draft into plain text and markers, keeping every character: joining `raw`/`text` gives the input back. */
export function segmentDraft(text: string): DraftSegment[] {
  const out: DraftSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER_RE)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ kind: "text", text: text.slice(last, at) });
    out.push({ kind: "marker", marker: KIND_OF[m[1]], raw: m[0], detail: (m[2] ?? "").trim() });
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

export function countMarkers(text: string): MarkerCounts {
  const counts: MarkerCounts = { to_be_confirmed: 0, default: 0, advocate: 0 };
  for (const s of segmentDraft(text)) if (s.kind === "marker") counts[s.marker] += 1;
  return counts;
}

export const MARKER_LABEL: Record<MarkerKind, string> = {
  to_be_confirmed: "To be confirmed",
  default: "Default",
  advocate: "Advocate",
};

// ---------------------------------------------------------------------------- stamp duty

export type StampDutyView =
  | { kind: "figures"; article: string; duty: string; source: string | null; advocateToConfirm: boolean }
  | { kind: "message"; message: string | null };

/**
 * What the stamp-duty panel may show. Article and duty appear only for `verified`, or for `check`
 * marked "advocate to confirm", and only when the row has both. For the other four statuses the row's
 * `message` is shown instead, whatever else the row carries: a figure on a `to_be_confirmed` row is
 * not drawn. A figure the row does not have is never filled in.
 */
export function stampDutyView(sd: StampDuty): StampDutyView {
  const showsFigures = sd.status === "verified" || sd.status === "check";
  if (showsFigures && sd.article && sd.duty) {
    return { kind: "figures", article: sd.article, duty: sd.duty, source: sd.source, advocateToConfirm: sd.status === "check" };
  }
  return { kind: "message", message: sd.message?.trim() || null };
}

// ---------------------------------------------------------------------------- notes

/**
 * A note for the screen, in plain words: the card code in front ("VEN-04: ", "NDA-09a: ") and
 * internal keys ("hr_stamp|") are taken out; the rest is the server's own wording.
 */
export function plainNote(note: string): string {
  let n = note.replace(/^\s*[A-Z]{2,8}-\d+[A-Za-z]?\s*:\s*/, "");
  n = n.replace(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\|\s*/g, "");
  n = n.replace(/\s{2,}/g, " ").trim();
  return n ? n[0].toUpperCase() + n.slice(1) : n;
}

/** The draft report in plain words: card ids (VEN-04, SHR-01) and internal keys are taken out. */
export function plainReport(report: string): string {
  let r = report.replace(/\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\|\s*/g, "");
  r = r.replace(/\(?\b[A-Z]{2,8}-\d+[A-Za-z]?\b\)?\s*:?\s*/g, "");
  r = r.replace(/\s+([,.;])/g, "$1").replace(/([,;])\1+/g, "$1").replace(/[ \t]{2,}/g, " ");
  return r.trim();
}

/**
 * The tier to print on a clause: the clause's own, else the draft's, else nothing.
 * Any value that says "verified" is never printed: no clause is shown as verified.
 */
export function clauseTier(clause: DraftClause, draft: Pick<DraftResult, "source_tier">): string | null {
  const raw = clause.source_tier ?? draft.source_tier;
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  if (!t || /\bverified\b/i.test(t)) return null;
  return t;
}
