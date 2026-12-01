import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DraftingOutput } from "@/components/domain/drafting-output";
import { ReviewLayers } from "@/components/domain/review-layers";
import { requestDraft } from "@/lib/api/drafting";
import { NOT_AVAILABLE_YET } from "@/lib/api/unavailable";
import { devPagesEnabled } from "@/lib/devOnly";
import {
  QUESTION_TOPICS,
  countMarkers,
  fieldOfLoc,
  readRefusal,
  MARKER_RE,
  segmentDraft,
  stampDutyView,
  type DraftOutcome,
  type DraftResult,
  type StampDuty,
  type StampStatus,
} from "@/lib/drafting";
import { DRAFT_CASES, MESSAGE_DEAL_DETAILS, MESSAGE_NOT_RELEASED, MESSAGE_STATE_CONFLICT, MESSAGE_TYPE_UNAVAILABLE, MOCK_DRAFT_LABEL, mockDraft, mockErrorBody } from "@/lib/mock/drafting.mock";
import { MOCK_FINDING_ROWS } from "@/lib/mock/findings.mock";
import { LAYERS_FIRST_PASS, LAYERS_ONE_SKIPPED, MOCK_LAYER_RUNS } from "@/lib/mock/layers.mock";

// The tests compile JSX the classic way, which looks for React in scope (see clientScreens.test.ts).
(globalThis as { React?: typeof React }).React = React;

const read = (...p: string[]) => readFileSync(path.join(__dirname, "..", ...p), "utf8");
const REFUSALS = ["validation", "deal-details", "not-released", "type-unavailable", "conflict"];
const caseOf = (id: string) => DRAFT_CASES.find((c) => c.id === id)!.request;
const success = (id: string): DraftResult => {
  const o = mockDraft(caseOf(id));
  if (!o.ok) throw new Error(`${id} was refused`);
  return o.result;
};
const html = (o: DraftOutcome) => renderToStaticMarkup(createElement(DraftingOutput, { outcome: o }));

describe("markers", () => {
  it("segmentDraft keeps every character, and finds the three kinds", () => {
    const text = "A [[TO BE CONFIRMED: Seat]] b [[DEFAULT: 30 days]] c [[ADVOCATE: judge this]] d";
    const segs = segmentDraft(text);
    expect(segs.map((s) => (s.kind === "text" ? s.text : s.raw)).join("")).toBe(text);
    expect(segs.filter((s) => s.kind === "marker").map((s) => (s.kind === "marker" ? s.marker : ""))).toEqual([
      "to_be_confirmed", "default", "advocate",
    ]);
  });

  it("counts markers, and a bare [[DEFAULT]] too, as the backend's pattern does", () => {
    expect(countMarkers("[[TO BE CONFIRMED]] [[DEFAULT]] [[DEFAULT: x]] [[OTHER: x]] [Seat]")).toEqual({
      to_be_confirmed: 1, default: 2, advocate: 0,
    });
  });
});

describe("stampDutyView", () => {
  const row = (status: StampStatus, over: Partial<StampDuty> = {}): StampDuty => ({
    state: "Karnataka", status, article: "Art X", duty: "Duty Y", source: "Src", message: "A message.", ...over,
  });

  it("shows article and duty for verified, without any 'confirm' line", () => {
    expect(stampDutyView(row("verified"))).toEqual({ kind: "figures", article: "Art X", duty: "Duty Y", source: "Src", advocateToConfirm: false });
  });

  it("shows article and duty for check, marked advocate to confirm", () => {
    expect(stampDutyView(row("check"))).toMatchObject({ kind: "figures", advocateToConfirm: true });
  });

  it.each(["to_be_confirmed", "not_mapped", "no_state", "no_map"] as const)("shows only the message for %s, even if the row carries figures", (status) => {
    expect(stampDutyView(row(status))).toEqual({ kind: "message", message: "A message." });
  });

  it("falls back to the message, never invents a figure, when verified or check has none", () => {
    expect(stampDutyView(row("verified", { article: null, duty: null }))).toEqual({ kind: "message", message: "A message." });
    expect(stampDutyView(row("check", { duty: null, message: null }))).toEqual({ kind: "message", message: null });
  });
});

describe("the mock of POST /documents/{doc_id}/draft", () => {
  it("answers a preview with markers, nothing saved and a stamp duty to check", () => {
    const r = success("preview-check");
    expect(r).toMatchObject({ saved: false, version_no: null, complete: false });
    expect(r.draft_label).toBe(MOCK_DRAFT_LABEL);
    expect(r.draft_label).toMatch(/^Draft for Advocate Settlement/);
    expect(r.stamp_duty.status).toBe("check");
    expect(r.markers.to_be_confirmed).toBeGreaterThan(0);
    expect(r.markers.default).toBeGreaterThan(0);
    expect(r.markers.advocate).toBeGreaterThan(0);
  });

  it("answers a saved draft with its version number", () => {
    expect(success("saved")).toMatchObject({ saved: true, version_no: 2 });
  });

  it("reaches all six stamp-duty statuses from the request", () => {
    const statuses = ["preview-check", "verified", "to-be-confirmed", "not-mapped", "no-state", "no-map"].map((id) => success(id).stamp_duty.status);
    expect(new Set(statuses)).toEqual(new Set(["verified", "check", "to_be_confirmed", "not_mapped", "no_state", "no_map"]));
  });

  it("gives a figure only on verified and check rows, and a message on the rest", () => {
    for (const c of DRAFT_CASES.filter((x) => !REFUSALS.includes(x.id))) {
      const sd = success(c.id).stamp_duty;
      const figures = sd.status === "verified" || sd.status === "check";
      expect(sd.article !== null, `${c.id} article`).toBe(figures);
      expect(sd.duty !== null, `${c.id} duty`).toBe(figures);
      if (!figures) expect(sd.message, c.id).toBeTruthy();
      expect(`${sd.article}${sd.duty}`, c.id).not.toMatch(/₹|Rs\.?\s?\d|\d{3,}/);
    }
  });

  it("keeps the counts, the complete flag and the questions in step with the text", () => {
    for (const c of DRAFT_CASES.filter((x) => !REFUSALS.includes(x.id))) {
      const r = success(c.id);
      expect(r.markers, c.id).toEqual(countMarkers(r.text));
      expect(r.complete, c.id).toBe(r.markers.to_be_confirmed + r.markers.default + r.markers.advocate === 0);
      expect(r.questions.flatMap((g) => g.questions).length, c.id).toBe(r.markers.to_be_confirmed);
      for (const cl of r.clauses) expect(r.text, c.id).toContain(cl.text);
    }
  });

  it("answers an answered blank without a marker or a question", () => {
    const o = mockDraft({ ...caseOf("preview-check"), terms: { purpose: "evaluating a supply deal" } });
    if (!o.ok) throw new Error("refused");
    expect(o.result.text).toContain("evaluating a supply deal");
    expect(o.result.questions.flatMap((g) => g.questions.map((q) => q.slot))).not.toContain("purpose");
  });

  it("answers a type-unavailable request with 422 and a conflict with 409, both { detail: text }", () => {
    const t = mockDraft(caseOf("type-unavailable"));
    const c = mockDraft(caseOf("conflict"));
    expect(t).toEqual({ ok: false, status: 422, refusal: { kind: "text", text: MESSAGE_TYPE_UNAVAILABLE } });
    expect(c).toEqual({ ok: false, status: 409, refusal: { kind: "text", text: MESSAGE_STATE_CONFLICT } });
  });

  it("builds every error body wrapped in detail, and reads it back to the same refusal", () => {
    for (const id of ["validation", "deal-details", "not-released", "type-unavailable", "conflict"]) {
      const e = mockErrorBody(caseOf(id));
      if (!e) throw new Error(`${id}: no error`);
      expect(Object.keys(e.body as object), id).toEqual(["detail"]);
      const o = mockDraft(caseOf(id));
      expect(o, id).toMatchObject({ ok: false, status: e.status, refusal: readRefusal(e.body) });
    }
    expect(mockErrorBody(caseOf("preview-check"))).toBeNull();
  });

  it("(a) answers an empty party or a term of 0 in FastAPI's validation shape, with loc and msg, and no text", () => {
    const o = mockDraft(caseOf("validation"));
    expect(o).toMatchObject({ ok: false, status: 422 });
    if (o.ok || o.refusal.kind !== "validation") throw new Error("expected a validation refusal");
    expect(o.refusal.detail).toEqual([
      { loc: ["body", "receiving_party"], msg: "String should have at least 1 character" },
      { loc: ["body", "term_months"], msg: "Input should be greater than or equal to 1" },
    ]);
    expect(Object.keys(o.refusal).sort()).toEqual(["detail", "kind"]);
  });

  it("(a) also answers a term above 120 months and an empty seat", () => {
    for (const [over, loc, msg] of [
      [{ term_months: 121 }, "term_months", "Input should be less than or equal to 120"],
      [{ seat: "" }, "seat", "String should have at least 1 character"],
      [{ disclosing_party: "" }, "disclosing_party", "String should have at least 1 character"],
    ] as const) {
      const o = mockDraft({ ...caseOf("preview-check"), ...over });
      if (o.ok || o.refusal.kind !== "validation") throw new Error("expected a validation refusal");
      expect(o.refusal.detail).toEqual([{ loc: ["body", loc], msg }]);
    }
  });

  it("(b) answers the same party twice, or a past date, with 'Please correct the deal details.' and issues", () => {
    const same = mockDraft({ ...caseOf("preview-check"), receiving_party: "  anaya textiles pvt ltd " });
    const past = mockDraft(caseOf("deal-details"));
    for (const o of [same, past]) {
      if (o.ok || o.refusal.kind !== "refused") throw new Error("expected a refusal");
      expect(o.refusal.message).toBe("Please correct the deal details.");
      expect(o.refusal.issues.length).toBeGreaterThan(0);
      expect(Object.keys(o.refusal).sort()).toEqual(["issues", "kind", "message"]);
    }
    if (same.ok || same.refusal.kind !== "refused" || past.ok || past.refusal.kind !== "refused") return;
    expect(same.refusal.issues).toEqual(["The disclosing party and the receiving party are the same."]);
    expect(past.refusal.issues).toEqual(["The effective date is in the past."]);
  });

  it("(b) answers a draft that cannot be released with 'The draft could not be released for review.'", () => {
    const o = mockDraft(caseOf("not-released"));
    if (o.ok || o.refusal.kind !== "refused") throw new Error("expected a refusal");
    expect(o.refusal.message).toBe("The draft could not be released for review.");
    expect(MESSAGE_NOT_RELEASED).toBe(o.refusal.message);
    expect(MESSAGE_DEAL_DETAILS).toBe("Please correct the deal details.");
  });

  it("checks field errors before deal details: an empty party is (a) even when the dates are wrong too", () => {
    const o = mockDraft({ ...caseOf("deal-details"), receiving_party: "" });
    if (o.ok) throw new Error("expected a refusal");
    expect(o.refusal.kind).toBe("validation");
  });

  it("skips clauses as {card_id, reason} only, no heading", () => {
    for (const s of success("preview-check").skipped) {
      expect(Object.keys(s).sort()).toEqual(["card_id", "reason"]);
    }
    expect(success("preview-check").skipped[0].reason).toBe("optional clause: 'personal_data_shared' not given for this deal");
  });

  it("asks under the backend's own topic strings, in the backend's order, and no label of its own", () => {
    const topics = success("preview-check").questions.map((g) => g.topic);
    expect(topics).toEqual(["Parties and the business", "Scope and performance"]);
    const positions = topics.map((t) => (QUESTION_TOPICS as readonly string[]).indexOf(t));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((x, y) => x - y)).toEqual(positions);
    expect(JSON.stringify(success("preview-check"))).not.toContain("The deal");
  });

  it("lists the eight topics exactly as the backend writes them", () => {
    expect([...QUESTION_TOPICS]).toEqual([
      "Parties and the business",
      "Money and payment",
      "Scope and performance",
      "Shares, vesting and transfers",
      "Intellectual property and confidentiality",
      "Term and termination",
      "Disputes and signing",
      "Other terms",
    ]);
  });

  it("writes notes as short plain lines", () => {
    const { notes } = success("preview-check");
    expect(notes).toContain("Cross-reference: clause 6 (Notices) is named in clause 1 (Parties)");
    expect(notes.some((n) => n.startsWith("NDA-09: check '"))).toBe(true);
    expect(notes.some((n) => n.startsWith("VEN-01: source not yet confirmed from official text: "))).toBe(true);
    for (const n of notes) expect(n).not.toMatch(/\n|\[\[/);
  });

  it("states no statute, article or rate of its own", () => {
    expect(JSON.stringify(success("verified"))).not.toMatch(/Act, \d{4}|\bs\.\s?\d|Article \d/);
  });
});

describe("reading an error body (422 or 409)", () => {
  it("reads FastAPI's validation shape: { detail: [{ loc, msg }] }", () => {
    expect(readRefusal({ detail: [{ loc: ["body", "term_months"], msg: "Input should be greater than or equal to 1", type: "greater_than_equal" }] })).toEqual({
      kind: "validation",
      detail: [{ loc: ["body", "term_months"], msg: "Input should be greater than or equal to 1" }],
    });
  });

  it("reads the wrapped refusal: { detail: { message, issues } }, and a message with no issues", () => {
    expect(readRefusal({ detail: { message: "The draft could not be released for review.", issues: ["a", "b"] } })).toEqual({
      kind: "refused", message: "The draft could not be released for review.", issues: ["a", "b"],
    });
    expect(readRefusal({ detail: { message: "Please correct the deal details." } })).toEqual({ kind: "refused", message: "Please correct the deal details.", issues: [] });
  });

  it("reads { detail: \"text\" } for contract type not available (422) and the state conflict (409)", () => {
    expect(readRefusal({ detail: "Contract type not available." })).toEqual({ kind: "text", text: "Contract type not available." });
    expect(readRefusal({ detail: "The document changed." })).toEqual({ kind: "text", text: "The document changed." });
  });

  it("does not read a top-level { message, issues }", () => {
    expect(readRefusal({ message: "The draft could not be released for review.", issues: ["a"] })).toBeNull();
    expect(readRefusal({ message: "Please correct the deal details." })).toBeNull();
  });

  it("reads nothing else", () => {
    for (const body of [null, "x", 3, {}, { text: "a draft" }, { detail: "" }, { detail: null }, { detail: {} }, { detail: { message: 3 } }, { detail: [{ msg: "no loc" }] }]) {
      expect(readRefusal(body), JSON.stringify(body)).toBeNull();
    }
  });

  it("names the field of a loc without the leading 'body'", () => {
    expect(fieldOfLoc(["body", "term_months"])).toBe("term_months");
    expect(fieldOfLoc(["body", "terms", "purpose"])).toBe("terms.purpose");
    expect(fieldOfLoc(["query", "version_no"])).toBe("query.version_no");
    expect(fieldOfLoc(["body"])).toBe("");
  });
});

describe("requestDraft", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("answers from the mock and makes no network call", async () => {
    vi.useFakeTimers();
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const pending = requestDraft("doc-1", caseOf("saved"));
    await vi.runAllTimersAsync();
    expect(await pending).toMatchObject({ ok: true, result: { saved: true } });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("refuses with the real backend on: no /draft route is called", async () => {
    vi.stubEnv("NEXT_PUBLIC_VIDHATA_DATA", "backend");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(requestDraft("doc-1", caseOf("saved"))).rejects.toThrow(NOT_AVAILABLE_YET);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("is labelled MOCK, and its only live call sits behind both flags", () => {
    const src = read("lib", "api", "drafting.ts");
    expect(src).toContain("MOCK");
    expect(src).not.toMatch(/fetch\(|authed\(/);
    expect(src).toContain("if (backendDataEnabled() && draftBackendEnabled()) return requestDraftLive(");
  });
});

describe("the Drafting output screen", () => {
  const preview = html({ ok: true, result: success("preview-check") });

  it("opens with the response's banner", () => {
    expect(preview).toContain('data-testid="draft-banner"');
    expect(preview).toContain("Draft for Advocate Settlement");
    expect(preview.indexOf("draft-banner")).toBeLessThan(preview.indexOf("The draft"));
  });

  it("draws each marker type as its own mark showing only its content, and says its kind to a screen reader", () => {
    for (const [kind, spoken, raw, shown] of [
      ["to_be_confirmed", "To be confirmed:", "[[TO BE CONFIRMED: Notice address of the disclosing party]]", "Notice address of the disclosing party"],
      ["default", "Default:", "[[DEFAULT: 3 years]]", "3 years"],
      ["advocate", "Advocate to confirm:", "[[ADVOCATE: confirm whether the right to seek an injunction should be stated, and in what words]]", "confirm whether the right to seek an injunction should be stated, and in what words"],
    ] as const) {
      expect(preview, kind).toContain(`data-marker="${kind}"`);
      expect(preview, kind).toContain(spoken);
      // Presentation only: the bracketed marker is kept as data so a copy can put it back.
      expect(preview, kind).toContain(`data-raw="${raw}"`);
      expect(preview, kind).toContain(`${shown}</mark>`);
    }
  });

  it("does not show the brackets or the TO BE CONFIRMED / DEFAULT / ADVOCATE prefix in the draft's clause text", () => {
    const clauses = preview.slice(preview.indexOf('id="draft-clauses"'), preview.indexOf('id="draft-skipped"'));
    const visible = clauses.replace(/<[^>]*>/g, "").replace(/data-raw="[^"]*"/g, "");
    expect(visible).not.toContain("[[");
    expect(visible).not.toMatch(/(TO BE CONFIRMED|DEFAULT|ADVOCATE):/);
  });

  it("draws the full text with the same calm markers, and keeps the original markers in the data", () => {
    const r = success("preview-check");
    const full = preview.slice(preview.indexOf("Full text, as returned"));
    expect(full).toContain("Full text, as returned");
    expect(full).toContain(r.text.split("\n")[0].replace(/'/g, "&#x27;"));
    expect(full).toContain('data-marker="to_be_confirmed"');
    const visible = full.replace(/<[^>]*>/g, "");
    expect(visible).not.toContain("[[");
    // The text itself is untouched: every marker is still in it, and each is kept as data-raw for a copy.
    for (const m of r.text.matchAll(MARKER_RE)) expect(full).toContain(`data-raw="${m[0].replace(/'/g, "&#x27;")}"`);
  });

  it("tells the three legend chips apart by more than colour: an outline, an icon and a word each", () => {
    expect(preview).toContain("border-dashed");
    expect(preview).toContain("border-solid");
    for (const icon of ["flag", "info", "person"]) expect(preview).toContain(`>${icon}<`);
  });

  it("shows the marker counts from the response", () => {
    const r = success("preview-check");
    expect(preview).toContain(`To be confirmed: ${r.markers.to_be_confirmed}`);
    expect(preview).toContain(`Default: ${r.markers.default}`);
    expect(preview).toContain(`Advocate: ${r.markers.advocate}`);
  });

  it("groups the open questions by topic", () => {
    expect(preview).toContain("Open questions");
    const escaped = (t: string) => t.replace(/'/g, "&#x27;");
    for (const g of success("preview-check").questions) {
      expect(preview).toContain(g.topic);
      for (const q of g.questions) expect(preview).toContain(escaped(q.prompt));
    }
  });

  it("lists the clauses left out, each with its reason", () => {
    expect(preview).toContain("Clauses left out");
    for (const s of success("preview-check").skipped) {
      expect(preview).toContain(s.card_id);
      expect(preview).toContain(s.reason.replace(/'/g, "&#x27;"));
    }
  });

  it("says a preview saved nothing, and a saved draft which version it is", () => {
    expect(preview).toContain('data-saved="false"');
    expect(preview).toContain("Preview · nothing was saved");
    expect(preview).not.toMatch(/Saved as version/);
    const saved = html({ ok: true, result: success("saved") });
    expect(saved).toContain('data-saved="true"');
    expect(saved).toContain("Saved as version 2");
    expect(saved).not.toContain("nothing was saved");
  });

  it("reads saved from the response, not from what was asked: a response that did not save says so", () => {
    const o = mockDraft({ ...caseOf("saved") });
    if (!o.ok) throw new Error("refused");
    const notSaved = html({ ok: true, result: { ...o.result, saved: false, version_no: null } });
    expect(notSaved).toContain("Preview · nothing was saved");
  });

  it("shows article and duty for a verified row, and article, duty and 'Advocate to confirm' for a check row", () => {
    const verified = html({ ok: true, result: success("verified") });
    expect(verified).toContain('data-stamp="article"');
    expect(verified).toContain('data-stamp="duty"');
    // The stamp panel's own line (an inline advocate marker may say "Advocate to confirm:" in the clause text).
    expect(verified).not.toContain('data-stamp="confirm"');
    expect(preview).toContain('data-stamp="article"');
    expect(preview).toContain("Advocate to confirm.");
  });

  it.each(["to-be-confirmed", "not-mapped", "no-state", "no-map"])("shows the message, and no article or duty, for %s", (id) => {
    const out = html({ ok: true, result: success(id) });
    expect(out).toContain('data-stamp="message"');
    expect(out).not.toContain('data-stamp="article"');
    expect(out).not.toContain('data-stamp="duty"');
    expect(out).toContain(success(id).stamp_duty.message!.replace(/'/g, "&#x27;"));
  });

  const gone = ["draft-banner", "data-marker", ">The draft</h2>", "Stamp duty", "Open questions", "Clauses left out", "data-stamp"];

  it("on a (b) 422 shows the response's own message as the headline, with its issues, and no draft", () => {
    for (const id of ["deal-details", "not-released"]) {
      const o = mockDraft(caseOf(id));
      if (o.ok || o.refusal.kind !== "refused") throw new Error("expected a refusal");
      const out = html(o);
      expect(out).toContain('role="alert"');
      expect(out).toContain('data-refusal="refused"');
      expect(out).toContain(`>${o.refusal.message}</h2>`);
      for (const issue of o.refusal.issues) expect(out).toContain(issue);
      for (const g of gone) expect(out, `${id}: ${g}`).not.toContain(g);
    }
  });

  it("on a 422 or 409 with { detail: \"text\" } shows that text, and no draft", () => {
    for (const id of ["type-unavailable", "conflict"]) {
      const o = mockDraft(caseOf(id));
      if (o.ok || o.refusal.kind !== "text") throw new Error("expected a text refusal");
      const out = html(o);
      expect(out).toContain('data-refusal="text"');
      expect(out).toContain(`>${o.refusal.text}</h2>`);
      for (const g of gone) expect(out, `${id}: ${g}`).not.toContain(g);
    }
  });

  it("never draws a raw body, brace, stack or class name, for any error case", () => {
    for (const id of ["validation", "deal-details", "not-released", "type-unavailable", "conflict"]) {
      const o = mockDraft(caseOf(id));
      if (o.ok) throw new Error("expected a refusal");
      const out = html(o);
      expect(out, id).not.toMatch(/&quot;detail&quot;|"detail"|\{|Traceback|Exception|\.py\b/);
    }
  });

  it("shows whatever message the response carries, not fixed text", () => {
    const out = html({ ok: false, status: 422, refusal: { kind: "refused", message: "A message nobody wrote in the UI.", issues: ["An issue."] } });
    expect(out).toContain("A message nobody wrote in the UI.");
    expect(out).not.toContain("Please correct the deal details.");
    expect(out).not.toContain("could not be released");
  });

  it("on an (a) 422 shows each msg with the field its loc names, and no draft", () => {
    const o = mockDraft(caseOf("validation"));
    if (o.ok) throw new Error("expected a refusal");
    const out = html(o);
    expect(out).toContain('data-refusal="validation"');
    expect(out).toContain('data-field="receiving_party"');
    expect(out).toContain("String should have at least 1 character");
    expect(out).toContain('data-field="term_months"');
    expect(out).toContain("Input should be greater than or equal to 1");
    for (const g of gone) expect(out, g).not.toContain(g);
  });

  it("on an (a) 422 shows the msg alone when the loc names no field", () => {
    const out = html({ ok: false, status: 422, refusal: { kind: "validation", detail: [{ loc: ["body"], msg: "Field required" }] } });
    expect(out).toContain("Field required");
    expect(out).not.toContain("data-field");
  });

  it("shows the question topics as given, and the notes as plain text", () => {
    const r = success("preview-check");
    for (const g of r.questions) expect(preview).toContain(`>${g.topic}</h3>`);
    expect(preview).not.toContain("The deal");
    for (const n of r.notes) expect(preview).toContain(n.replace(/'/g, "&#x27;"));
    expect(preview).not.toContain('data-marker="to_be_confirmed">NDA');
  });
});

describe("the Layers panel on the advocate's review page", () => {
  it("shows the per-layer finding counts, and says so when nothing is recorded", () => {
    const withCounts = renderToStaticMarkup(createElement(ReviewLayers, { layers: LAYERS_ONE_SKIPPED, clauseCount: 9, draft: 1 }));
    expect(withCounts).toContain("2 findings");
    expect(withCounts).toContain("6 of 7 layers ran, 1 skipped.");
    expect(withCounts).not.toMatch(/All 7 layers ran/);
    const none = renderToStaticMarkup(createElement(ReviewLayers, { layers: null, clauseCount: 9, draft: 1 }));
    expect(none).toContain("Which layers ran is not recorded yet.");
    expect(none).not.toMatch(/\d+ of \d+ layers ran|All 7/);
  });

  it("gives the review document counts that match its own findings, layer by layer", () => {
    expect(MOCK_LAYER_RUNS["doc-nda-first-pass"]).toBe(LAYERS_FIRST_PASS);
    const counted = LAYERS_FIRST_PASS.reduce((n, l) => n + (l.findings ?? 0), 0);
    expect(counted).toBe(MOCK_FINDING_ROWS.filter((r) => r.origin === "agent").length);
    for (const l of LAYERS_FIRST_PASS) {
      expect(l.findings, `layer ${l.layer}`).toBe(MOCK_FINDING_ROWS.filter((r) => r.layer === l.layer).length);
    }
  });

  it("is passed by the advocate's review page, read from what was recorded, and not by the client's", () => {
    const review = read("app", "(lawyer)", "review", "[id]", "page.tsx");
    expect(review).toContain("getLayerRuns(params.id)");
    expect(review).toContain("<ReviewLayers");
    expect(read("components", "document", "workspace.tsx")).toContain('{role === "advocate" && layers}');
    expect(read("app", "(client)", "documents", "[id]", "page.tsx")).not.toMatch(/ReviewLayers|showFindings/);
    expect(read("components", "domain", "coverage-panel.tsx")).not.toContain("showFindings");
  });
});

describe("the /dev pages are not reachable in production", () => {
  it("answers only when NODE_ENV is development", () => {
    expect(devPagesEnabled("development")).toBe(true);
    for (const env of ["production", "test", "", undefined]) expect(devPagesEnabled(env as string | undefined), String(env)).toBe(false);
  });

  it("is checked by the dev layout and by the layers and drafting pages themselves", () => {
    for (const f of [["app", "dev", "layout.tsx"], ["app", "dev", "layers", "page.tsx"], ["app", "dev", "drafting", "page.tsx"]]) {
      const src = read(...f);
      expect(src, f.join("/")).toContain("devPagesEnabled()");
      expect(src, f.join("/")).toContain("notFound()");
    }
  });
});

describe("the State and status of the stamp duty belong to the backend, not the screen", () => {
  const sources = [
    ["components", "domain", "drafting-output.tsx"],
    ["lib", "drafting.ts"],
    ["lib", "api", "drafting.ts"],
    ["app", "dev", "drafting", "page.tsx"],
  ];

  it("has no stamp_state, and no seat-to-State or seat-to-status mapping, outside the mock 'backend'", () => {
    for (const f of sources) {
      const src = read(...f);
      expect(src, f.join("/")).not.toMatch(/stamp_state|STATE_OF_SEAT|STATUS_OF_STATE|STATUS_OF_SEAT/);
      expect(src, f.join("/")).not.toMatch(/bengaluru|mumbai|chennai|kolkata|karnataka|maharashtra/i);
      expect(src, f.join("/")).not.toMatch(/\bseat\b[^\n]*\bstatus\b|\bstatus\b[^\n]*\bseat\b/);
    }
  });

  it("derives the State from the seat only: a stamp_state in terms changes nothing", () => {
    const plain = mockDraft(caseOf("preview-check"));
    const withTerm = mockDraft({ ...caseOf("preview-check"), terms: { stamp_state: "Maharashtra" } });
    if (!plain.ok || !withTerm.ok) throw new Error("refused");
    expect(withTerm.result.stamp_duty).toEqual(plain.result.stamp_duty);
    expect(withTerm.result.stamp_duty.state).toBe("Karnataka");
    const noSeatState = mockDraft({ ...caseOf("preview-check"), seat: "Pune", terms: { stamp_state: "Maharashtra" } });
    if (!noSeatState.ok) throw new Error("refused");
    expect(noSeatState.result.stamp_duty).toMatchObject({ state: null, status: "no_state" });
  });

  it("draws the status the response carries: a response whose status disagrees with its seat is drawn as the response says", () => {
    const base = success("preview-check"); // seat Bengaluru, check
    const asVerified = html({ ok: true, result: { ...base, stamp_duty: { ...base.stamp_duty, status: "verified", message: null } } });
    expect(asVerified).toContain('data-stamp-status="verified"');
    expect(asVerified).toContain('data-stamp="article"');
    expect(asVerified).not.toContain('data-stamp="confirm"');
    const asNoState = html({ ok: true, result: { ...base, stamp_duty: { ...base.stamp_duty, status: "no_state", message: "No State was given." } } });
    expect(asNoState).toContain('data-stamp-status="no_state"');
    expect(asNoState).not.toContain('data-stamp="article"');
    expect(asNoState).toContain("No State was given.");
  });

  it("makes stampDutyView a function of the row alone", () => {
    expect(stampDutyView.length).toBe(1);
  });
});

describe("no [STUB] text in the frontend", () => {
  const STUB = "[" + "STUB" + "]";
  function walk(dir: string): string[] {
    return readdirSync(path.join(__dirname, "..", dir), { withFileTypes: true }).flatMap((e) => {
      const rel = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === "node_modules" || e.name === ".next" ? [] : walk(rel);
      return /\.(ts|tsx|json|md)$/.test(e.name) && !/\.test\.ts$/.test(e.name) ? [rel] : [];
    });
  }

  it("is in no UI source, mock or fixture (tests that name it are left out)", () => {
    const files = [...walk("app"), ...walk("components"), ...walk("lib")];
    expect(files.length).toBeGreaterThan(100);
    const hits = files.filter((f) => /\[\s*STUB\s*\]/i.test(readFileSync(path.join(__dirname, "..", f), "utf8")));
    expect(hits, `${STUB} found in: ${hits.join(", ")}`).toEqual([]);
  });
});
