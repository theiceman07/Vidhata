import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
vi.mock("@/lib/auth/supabaseClient", () => ({ getSupabaseClient: () => ({ auth: { getSession } }) }));

import { DraftingOutput } from "@/components/domain/drafting-output";
import { requestDraftLive } from "@/lib/api/drafting";
import { stampDutyView, type DraftResult } from "@/lib/drafting";

// The tests compile JSX the classic way, which looks for React in scope (see clientScreens.test.ts).
(globalThis as { React?: typeof React }).React = React;

// Row shapes as the backend's app/drafting/stamp.py returns them; the values are made up.
const FIGURES = { article: "Sample article", duty: "Sample duty", e_stamping: "yes", registration: "no", source: "Sample source", link: "x", notes: "Sample note" };
const ROWS = [
  { state: null, status: "no_state", message: "No State message" },
  { state: "Delhi", status: "to_be_confirmed", message: "To be confirmed message" },
  { state: "Kerala", status: "not_mapped", message: "Not mapped message" },
  { state: "Kerala", status: "no_map", message: "No map message" },
  { state: "Maharashtra", status: "verified", ...FIGURES },
  { state: "Maharashtra", status: "check", ...FIGURES },
];

const REQ = { disclosing_party: "A Pvt Ltd", receiving_party: "B Pvt Ltd", effective_date: "2026-12-10", term_months: 12, seat: "Mumbai", preview: true };

const reply = (stamp_duty: unknown, draft_label = "Draft for Advocate Settlement: provisional library clauses") => ({
  text: "Draft", draft_label, client_may_read_draft: true, clauses: [], questions: [], stamp_duty,
  markers: { to_be_confirmed: 0, defaults: 0, advocate_notes: 0 }, complete: true, skipped: [], notes: [],
  report: "r", version_no: null, saved: false,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const call = (status: number, body: unknown) => requestDraftLive("d", REQ, async () => json(status, body));

async function draftOf(stamp: unknown, label?: string): Promise<DraftResult> {
  const out = await call(200, reply(stamp, label));
  if (!out.ok) throw new Error("expected a draft");
  return out.result as DraftResult;
}

const render = (result: DraftResult) => renderToStaticMarkup(createElement(DraftingOutput, { outcome: { ok: true, result } }));

beforeEach(() => getSession.mockResolvedValue({ data: { session: { access_token: "tok", user: { id: "u" } } } }));

describe("stamp duty rows as the backend sends them", () => {
  it.each(ROWS)("draws a draft for status $status", async (row) => {
    const view = stampDutyView((await draftOf(row)).stamp_duty);
    if (row.status === "verified" || row.status === "check") {
      expect(view).toMatchObject({ kind: "figures", article: "Sample article", duty: "Sample duty", advocateToConfirm: row.status === "check" });
    } else {
      expect(view).toEqual({ kind: "message", message: (row as { message: string }).message });
    }
  });

  it("reads the missing figure fields as null", async () => {
    expect((await draftOf(ROWS[1])).stamp_duty).toMatchObject({ article: null, duty: null, source: null });
  });
});

describe("the server's error text", () => {
  it.each([
    [401, "Invalid or missing token"],
    [403, "Not allowed for your role"],
    [404, "Document not found"],
    [503, "File storage is not configured"],
  ])("shows the detail of a %i", async (status, detail) => {
    await expect(call(status, { detail })).rejects.toMatchObject({ message: detail, status });
  });

  it("keeps the fixed message when a 404 has no detail text", async () => {
    await expect(call(404, { detail: { raw: 1 } })).rejects.toMatchObject({ message: "That document was not found." });
  });

  it("does not take a 500's detail", async () => {
    await expect(call(500, { detail: "boom" })).rejects.toMatchObject({ code: "server", message: "Something went wrong on the server. Try again in a moment." });
  });

  it("replaces a raw validator dump with the deal-details message", async () => {
    const dump = "1 validation error for DealFacts\n  Value error, party_a and party_b must be different [type=value_error, input_value={}, input_type=dict]\n    For further information visit https://errors.pydantic.dev/2/v/value_error";
    expect(await call(422, { detail: dump })).toEqual({ ok: false, status: 422, refusal: { kind: "text", text: "Please correct the deal details." } });
  });

  it("replaces a dump that counts several errors", async () => {
    const out = await call(422, { detail: "2 validation errors for DealFacts\nparty_a.name\n  Value error" });
    expect(out).toMatchObject({ refusal: { text: "Please correct the deal details." } });
  });

  it("shows any other 422 text as sent", async () => {
    const out = await call(422, { detail: "Drafting is not available yet for 'sow'" });
    expect(out).toMatchObject({ refusal: { text: "Drafting is not available yet for 'sow'" } });
  });
});

describe("a backend in stub mode", () => {
  // The stub's whole reply, as the backend's app/agents/fixtures.py sample_draft shapes it.
  const STUB = {
    draft_label: "STUB DRAFT: staging clauses, not verified",
    source_tier: "staging",
    clauses: [{ clause_no: "1", heading: "Parties", text: "Stub clause wording.", citation: "x", source_tier: "staging" }],
  };
  const MESSAGE = "The drafting service is in test mode. This is not a real draft.";

  it("is its own state, not a draft and not a bad reply", async () => {
    expect(await call(200, STUB)).toEqual({ ok: false, status: 200, refusal: { kind: "test_mode", text: MESSAGE } });
  });

  it("says so on the page and draws nothing of the stub", async () => {
    const html = renderToStaticMarkup(createElement(DraftingOutput, { outcome: await call(200, STUB) }));
    expect(html).toContain('data-refusal="test_mode"');
    expect(html).toContain(MESSAGE);
    expect(html).not.toMatch(/Stub clause wording|STUB DRAFT|Parties/);
    expect(html).not.toContain('data-testid="draft-banner"');
  });

  it.each([
    ["a reply with only some real fields missing", { ...STUB, text: "t" }],
    ["a full reply missing one field", { ...reply(ROWS[0]), text: undefined }],
    ["an empty object", {}],
    ["a reply with no clause list", { draft_label: "x" }],
  ])("is not claimed for %s: that stays a bad reply", async (_name, body) => {
    await expect(call(200, body)).rejects.toMatchObject({ code: "bad_reply" });
  });
});

describe("the draft label", () => {
  const BANNER = 'data-testid="draft-banner"';
  const count = (html: string, needle: string) => html.split(needle).length - 1;

  it.each([
    "Draft for Advocate Settlement: provisional library clauses",
    "Draft, yet to be vetted by a legal expert",
    "Some other label",
  ])("prints the server's label once and adds no other line: %s", async (label) => {
    const html = render(await draftOf(ROWS[0], label));
    expect(count(html, BANNER)).toBe(1);
    expect(html).toContain(label);
    expect(html).not.toContain('data-testid="draft-settlement-line"');
  });

  it("adds no settlement line of its own above the new label", async () => {
    const html = render(await draftOf(ROWS[0], "Draft, yet to be vetted by a legal expert"));
    expect(html).not.toContain("Draft for Advocate Settlement");
  });
});
