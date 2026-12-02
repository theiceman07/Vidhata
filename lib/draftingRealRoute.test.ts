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
  text: "Draft", draft_label, clauses: [], questions: [], stamp_duty,
  markers: { to_be_confirmed: 0, defaults: 0, advocate_notes: 0 }, complete: true, skipped: [], notes: [],
  report: "r", version_no: null, saved: false,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const call = (status: number, body: unknown) => requestDraftLive("d", REQ, async () => json(status, body));

async function draftOf(stamp: unknown, label?: string): Promise<DraftResult> {
  const out = await call(200, reply(stamp, label));
  if (!out.ok) throw new Error("expected a draft");
  return out.result;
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

describe("the settlement line", () => {
  const LINE = 'data-testid="draft-settlement-line"';

  it("sits above a label that does not say it", async () => {
    const html = render(await draftOf(ROWS[0], "Draft from the verified clause library"));
    expect(html).toContain(LINE);
    expect(html.indexOf("Draft for Advocate Settlement")).toBeLessThan(html.indexOf("Draft from the verified clause library"));
  });

  it("is not repeated when the label already says it", async () => {
    expect(render(await draftOf(ROWS[0]))).not.toContain(LINE);
  });
});
