import {
  QUESTION_TOPICS,
  countMarkers,
  readRefusal,
  type DraftClause,
  type DraftOutcome,
  type DraftQuestionGroup,
  type DraftErrorStatus,
  type DraftRequest,
  type StampDuty,
  type StampStatus,
  type ValidationDetail,
} from "@/lib/drafting";

/**
 * MOCK. The Drafting Agent's answer to POST /documents/{doc_id}/draft, in the shape agreed with
 * Poornaa (lib/drafting.ts). Nothing is generated: it is one fixed NDA with the party names, date,
 * term and seat filled in from the request, and the blanks the request did not answer left as
 * markers. Nothing is saved, whatever `saved` says: `saved: true` and `version_no` here are the
 * mock's stand-in for what the real call will report.
 *
 * It is written so that every case the screen must draw can be reached by changing the request:
 *  - preview true  -> `saved: false`, `version_no: null`; preview false -> `saved: true`, `version_no: 2`
 *  - the seat alone picks the State, and so the stamp-duty status, below
 * Every error body is wrapped in `detail`, as the real call sends it; the mock builds that body and
 * reads it with `readRefusal`, so the mock and the real swap share one parser:
 *  - an empty party or seat, or a term outside 1 to 120 months -> 422 `{ detail: [{ loc, msg }] }`
 *  - the same party twice, or an effective date before MOCK_TODAY -> 422 `{ detail: { message, issues } }`,
 *    "Please correct the deal details."
 *  - `terms.mock_unreleasable` set (a switch that exists only in this mock) -> 422 `{ detail: { message, issues } }`,
 *    "The draft could not be released for review."
 *  - `terms.mock_unavailable` set (mock-only) -> 422 `{ detail: "text" }`, contract type not available
 *  - `terms.mock_conflict` set (mock-only) -> 409 `{ detail: "text" }`, the state conflict
 * An error carries no draft text.
 * The statutes' article and duty are never real here: where a figure is shown it says it is a mock.
 */

export const MOCK_DRAFT_LABEL =
  "Draft for Advocate Settlement. Clauses are provisional and have not been settled by an advocate. Markers such as [[TO BE CONFIRMED]], [[DEFAULT]] and [[ADVOCATE]] must be resolved before use.";

/** Seat -> State, as the contract says the seat sets the State for stamp duty. */
const STATE_OF_SEAT: Record<string, string> = {
  bengaluru: "Karnataka",
  mumbai: "Maharashtra",
  delhi: "Delhi",
  chennai: "Tamil Nadu",
  kolkata: "West Bengal",
};

/** State -> the status the mock gives its row, so each of the six can be reached. */
const STATUS_OF_STATE: Record<string, StampStatus> = {
  Maharashtra: "verified",
  Karnataka: "check",
  Delhi: "to_be_confirmed",
  "Tamil Nadu": "not_mapped",
  "West Bengal": "no_map",
};

const MOCK_FIGURES = {
  article: "Mock article (sample entry, not a real article)",
  duty: "Mock duty (sample entry, not a real rate)",
  source: "Mock source",
};

function stampDuty(request: DraftRequest): StampDuty {
  // The State comes from the seat only (Tejaswi, 29 Nov); no frontend override.
  const state = STATE_OF_SEAT[request.seat.trim().toLowerCase()] || null;
  if (!state) {
    return {
      state: null, status: "no_state", article: null, duty: null, source: null,
      message: "No State was given, so no stamp duty is shown. Add the State of execution.",
    };
  }
  const status = STATUS_OF_STATE[state] ?? "not_mapped";
  const figures = status === "verified" || status === "check";
  const message: Record<StampStatus, string | null> = {
    verified: null,
    check: "Provisional entry. Your advocate confirms the amount before you sign.",
    to_be_confirmed: `The stamp duty for ${state} is still being confirmed. Your advocate confirms the amount before you sign.`,
    not_mapped: `This agreement is not mapped to a stamp duty entry in ${state} yet. Your advocate confirms the amount before you sign.`,
    no_state: "No State was given.",
    no_map: `There is no stamp duty entry for ${state} yet. Your advocate confirms the amount before you sign.`,
  };
  return {
    state,
    status,
    article: figures ? MOCK_FIGURES.article : null,
    duty: figures ? MOCK_FIGURES.duty : null,
    source: figures ? MOCK_FIGURES.source : null,
    message: message[status],
  };
}

/** The mock's "today", so a past date means the same thing on every day the tests run. */
export const MOCK_TODAY = "2026-11-29";

export const MESSAGE_DEAL_DETAILS = "Please correct the deal details.";
export const MESSAGE_NOT_RELEASED = "The draft could not be released for review.";

/** FastAPI's own errors for a missing or out-of-range field, as the real call will send them. */
export function validationErrors(request: DraftRequest): ValidationDetail[] {
  const errors: ValidationDetail[] = [];
  if (request.disclosing_party === "") errors.push({ loc: ["body", "disclosing_party"], msg: "String should have at least 1 character" });
  if (request.receiving_party === "") errors.push({ loc: ["body", "receiving_party"], msg: "String should have at least 1 character" });
  if (!Number.isInteger(request.term_months)) {
    errors.push({ loc: ["body", "term_months"], msg: "Input should be a valid integer" });
  } else if (request.term_months < 1) {
    errors.push({ loc: ["body", "term_months"], msg: "Input should be greater than or equal to 1" });
  } else if (request.term_months > 120) {
    errors.push({ loc: ["body", "term_months"], msg: "Input should be less than or equal to 120" });
  }
  if (request.seat === "") errors.push({ loc: ["body", "seat"], msg: "String should have at least 1 character" });
  return errors;
}

/** Details that are valid in form but wrong: our `{ detail: { message, issues } }`. */
export function dealDetailIssues(request: DraftRequest): string[] {
  const issues: string[] = [];
  const a = (request.disclosing_party ?? "").trim().toLowerCase();
  if (a !== "" && a === (request.receiving_party ?? "").trim().toLowerCase()) {
    issues.push("The disclosing party and the receiving party are the same.");
  }
  if (request.effective_date < MOCK_TODAY) issues.push("The effective date is in the past.");
  return issues;
}

export const MESSAGE_TYPE_UNAVAILABLE = "This contract type is not available yet.";
export const MESSAGE_STATE_CONFLICT = "This document has changed since the draft was requested. Reload it and try again.";

/** The wrapped body and status the real call would send for this request, or null when it drafts. */
export function mockErrorBody(request: DraftRequest): { status: DraftErrorStatus; body: unknown } | null {
  const errors = validationErrors(request);
  if (errors.length) return { status: 422, body: { detail: errors } };
  if (request.terms?.mock_unavailable) return { status: 422, body: { detail: MESSAGE_TYPE_UNAVAILABLE } };
  if (request.terms?.mock_conflict) return { status: 409, body: { detail: MESSAGE_STATE_CONFLICT } };
  const issues = dealDetailIssues(request);
  if (issues.length) return { status: 422, body: { detail: { message: MESSAGE_DEAL_DETAILS, issues } } };
  if (request.terms?.mock_unreleasable) {
    return {
      status: 422,
      body: {
        detail: {
          message: MESSAGE_NOT_RELEASED,
          issues: ["Clause 3: a cross-reference could not be resolved.", "Clause 4: wording is still a placeholder."],
        },
      },
    };
  }
  return null;
}

export function mockDraft(request: DraftRequest): DraftOutcome {
  const err = mockErrorBody(request);
  if (err) {
    const refusal = readRefusal(err.body);
    if (!refusal) throw new Error("mock error body is not a known shape");
    return { ok: false, status: err.status, refusal };
  }

  const terms = request.terms ?? {};
  const kind = request.mutual === false ? "One-way" : "Mutual";
  const blank = (slot: string, label: string) => terms[slot]?.trim() || `[[TO BE CONFIRMED: ${label}]]`;
  const disclosingAddress = blank("notice_address_disclosing", "Notice address of the disclosing party");
  const receivingAddress = blank("notice_address_receiving", "Notice address of the receiving party");
  const purpose = blank("purpose", "Purpose of the disclosure");
  const survival = terms.survival_years?.trim() || "[[DEFAULT: 3 years]]";

  const clauses: DraftClause[] = [
    {
      clause_no: "1", heading: "Parties", source_tier: "provisional",
      text: `This ${kind} Non-Disclosure Agreement is made on ${request.effective_date} between ${(request.disclosing_party ?? "").trim()} (the Disclosing Party) and ${(request.receiving_party ?? "").trim()} (the Receiving Party).`,
    },
    {
      clause_no: "2", heading: "Purpose", source_tier: "provisional",
      text: `Confidential Information is disclosed only for ${purpose}.`,
    },
    {
      clause_no: "3", heading: "Term and survival", source_tier: "provisional",
      text: `This Agreement runs for ${request.term_months} months from the date above. The duty of confidence survives for ${survival} after it ends.`,
    },
    {
      clause_no: "4", heading: "Remedies", source_tier: "provisional",
      text: "[[ADVOCATE: confirm whether the right to seek an injunction should be stated, and in what words]]",
    },
    {
      clause_no: "5", heading: "Governing law and jurisdiction", source_tier: "provisional",
      text: `This Agreement is governed by the laws of India. The courts at ${request.seat.trim()} have jurisdiction.`,
    },
    {
      clause_no: "6", heading: "Notices", source_tier: "provisional",
      text: `Notices go to ${disclosingAddress} for the Disclosing Party and to ${receivingAddress} for the Receiving Party.`,
    },
  ];
  const text = clauses.map((c) => `${c.clause_no}. ${c.heading}\n${c.text}`).join("\n\n");

  // Topics are the backend's own strings (QUESTION_TOPICS), emitted in the backend's order.
  const open = [
    ["notice_address_disclosing", QUESTION_TOPICS[0], "What is the disclosing party's notice address?"],
    ["notice_address_receiving", QUESTION_TOPICS[0], "What is the receiving party's notice address?"],
    ["purpose", QUESTION_TOPICS[2], "For what purpose is the information disclosed?"],
  ] as const;
  const questions: DraftQuestionGroup[] = [];
  for (const [slot, topic, prompt] of open) {
    if (terms[slot]?.trim()) continue;
    const group = questions.find((g) => g.topic === topic) ?? questions[questions.push({ topic, questions: [] }) - 1];
    group.questions.push({ slot, prompt });
  }

  const markers = countMarkers(text);
  const saved = request.preview === false;
  return {
    ok: true,
    result: {
      text,
      draft_label: MOCK_DRAFT_LABEL,
      clauses,
      questions,
      stamp_duty: stampDuty(request),
      markers,
      complete: markers.to_be_confirmed + markers.default + markers.advocate === 0,
      // {card_id, reason} only: the backend sends no heading.
      skipped: [
        { card_id: "NDA-07", reason: "optional clause: 'personal_data_shared' not given for this deal" },
        { card_id: "NDA-11", reason: "optional clause: 'non_solicit' not given for this deal" },
      ],
      // Short plain lines for the advocate, as the backend writes them.
      notes: [
        "NDA-09: check 'return or destruction of materials' against how the parties hold the information",
        "Cross-reference: clause 6 (Notices) is named in clause 1 (Parties)",
        "VEN-01: source not yet confirmed from official text: stamp duty entry for the State",
      ],
      report: "Drafted from 6 of 8 clause cards. 2 skipped, with reasons.",
      version_no: saved ? 2 : null,
      saved,
    },
  };
}

/** Requests that reach each case, for the development page and the tests. */
const BASE: DraftRequest = {
  disclosing_party: "Anaya Textiles Pvt Ltd",
  receiving_party: "Tarang Components Pvt Ltd",
  effective_date: "2026-12-01",
  term_months: 24,
  seat: "Bengaluru",
  mutual: true,
  preview: true,
};

export const DRAFT_CASES: { id: string; title: string; request: DraftRequest }[] = [
  { id: "preview-check", title: "Preview, markers, stamp duty to check", request: BASE },
  { id: "saved", title: "Saved as a version", request: { ...BASE, preview: false } },
  { id: "verified", title: "Stamp duty verified", request: { ...BASE, seat: "Mumbai" } },
  { id: "to-be-confirmed", title: "Stamp duty: to be confirmed", request: { ...BASE, seat: "Delhi" } },
  { id: "not-mapped", title: "Stamp duty: not mapped", request: { ...BASE, seat: "Chennai" } },
  { id: "no-state", title: "Stamp duty: no State", request: { ...BASE, seat: "Pune" } },
  { id: "no-map", title: "Stamp duty: no map", request: { ...BASE, seat: "Kolkata" } },
  { id: "validation", title: "422 (a): validation errors", request: { ...BASE, receiving_party: "", term_months: 0 } },
  { id: "deal-details", title: "422 (b): correct the deal details", request: { ...BASE, effective_date: "2025-01-01" } },
  { id: "not-released", title: "422 (b): could not be released", request: { ...BASE, terms: { mock_unreleasable: "1" } } },
  { id: "type-unavailable", title: "422 (c): contract type not available", request: { ...BASE, terms: { mock_unavailable: "1" } } },
  { id: "conflict", title: "409: state conflict", request: { ...BASE, terms: { mock_conflict: "1" } } },
];
